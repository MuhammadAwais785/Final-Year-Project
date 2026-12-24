const { getSupabase, throwIfSupabaseError, isMissingRpcError } = require('../config/db');
const { httpError } = require('../utils/httpError');
const { pinVersion } = require('../services/parentPin');

const MAX_CAS_RETRIES = 4;

const PUBLIC_SELECT = 'id, name, email, language, pin_hash, token_version, created_at, updated_at';

function toPublicGuardian(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    language: row.language,
    hasPin: Boolean(row.pin_hash),
    ...(row.pin_hash ? { pinVersion: pinVersion(row.pin_hash) } : {})
  };
}

/**
 * Finds a guardian account by normalized email address (includes hashes & security state).
 */
async function findByEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return null;

  const { data, error } = await getSupabase()
    .from('guardians')
    .select('*')
    .eq('email', normalized)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data;
}

/**
 * Finds a guardian row by id including secrets and lockout metadata (server-internal only).
 */
async function findByIdWithSecrets(id) {
  if (!id) return null;

  const { data, error } = await getSupabase()
    .from('guardians')
    .select('*')
    .eq('id', id)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data;
}

/**
 * Lightweight lookup for JWT revocation checks.
 */
async function findAuthState(id) {
  if (!id) return null;

  const { data, error } = await getSupabase()
    .from('guardians')
    .select('id, token_version')
    .eq('id', id)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data;
}

/**
 * Finds a guardian's public profile by id (never exposes password_hash or pin_hash).
 */
async function findById(id) {
  if (!id) return null;

  const { data, error } = await getSupabase()
    .from('guardians')
    .select(PUBLIC_SELECT)
    .eq('id', id)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toPublicGuardian(data) : null;
}

/** Persist the signup only after its email code has been confirmed. */
async function createVerified({ name, email, passwordHash, language, legacy }) {
  const fields = { name, email, password_hash: passwordHash, language };
  const guardians = getSupabase().from('guardians');
  if (legacy) {
    // Do not overwrite a guardian that was activated while verification was pending.
    const { data, error } = await guardians
      .update({
        ...fields,
        password_reset_hash: null,
        password_reset_expires_at: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', legacy.id)
      .eq('email', email)
      .eq('password_reset_hash', legacy.marker)
      .select('id')
      .maybeSingle();
    throwIfSupabaseError(error);
    if (!data) throw httpError(409, 'Email is already registered');
    return;
  }
  const { error } = await guardians.insert({ ...fields, token_version: 1, pin_failed_attempts: 0 });
  throwIfSupabaseError(error);
}

/**
 * Updates allowed guardian profile fields (name and/or language).
 */
async function updateProfile(id, updates) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(PUBLIC_SELECT)
    .maybeSingle();

  throwIfSupabaseError(error);
  return data ? toPublicGuardian(data) : null;
}

/**
 * Updates a guardian's password hash and increments token_version to revoke prior JWTs.
 */
async function setPasswordHash(id, passwordHash) {
  const supabase = getSupabase();
  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('set_guardian_password_atomic', {
      p_guardian_id: id,
      p_password_hash: passwordHash
    });

    if (!error) {
      return data ? (data.token_version ?? 1) : null;
    }
    if (!isMissingRpcError(error)) {
      throwIfSupabaseError(error);
    }
  }

  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt += 1) {
    const state = await findAuthState(id);
    if (!state) return null;
    const currentVersion = state.token_version ?? 1;
    const nextVersion = currentVersion + 1;

    const { data, error } = await supabase
      .from('guardians')
      .update({
        password_hash: passwordHash,
        token_version: nextVersion,
        password_reset_hash: null,
        password_reset_expires_at: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('token_version', currentVersion)
      .select('id, token_version')
      .maybeSingle();

    throwIfSupabaseError(error);
    if (data) return data.token_version ?? nextVersion;
  }

  const conflict = new Error('Concurrent password update conflict, please retry');
  conflict.status = 409;
  throw conflict;
}

/**
 * Bumps token_version on logout so existing JWTs become rejected immediately.
 */
async function incrementTokenVersion(id) {
  const supabase = getSupabase();
  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('bump_guardian_token_version', {
      p_guardian_id: id
    });

    if (!error) {
      return data !== null && data !== undefined;
    }
    if (!isMissingRpcError(error)) {
      throwIfSupabaseError(error);
    }
  }

  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt += 1) {
    const state = await findAuthState(id);
    if (!state) return false;
    const currentVersion = state.token_version ?? 1;
    const nextVersion = currentVersion + 1;

    const { data, error } = await supabase
      .from('guardians')
      .update({ token_version: nextVersion, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('token_version', currentVersion)
      .select('id')
      .maybeSingle();

    throwIfSupabaseError(error);
    if (data) return true;
  }

  return false;
}

/**
 * Stores a hashed single-use password reset code and expiry timestamp.
 */
async function setPasswordResetToken(id, resetHash, expiresAtIso) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .update({
      password_reset_hash: resetHash,
      password_reset_expires_at: expiresAtIso,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('id')
    .maybeSingle();

  throwIfSupabaseError(error);
  return Boolean(data);
}

/**
 * Updates failed PIN attempt counter / lock window (BR-34).
 */
async function setPinLockState(id, { failedAttempts, lockedUntil }) {
  const { error } = await getSupabase()
    .from('guardians')
    .update({
      pin_failed_attempts: failedAttempts,
      pin_locked_until: lockedUntil,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select('id')
    .maybeSingle();

  throwIfSupabaseError(error);
}

/**
 * Atomically records a failed PIN attempt and applies lockout when maxAttempts is reached.
 */
async function recordPinFailure(id, { maxAttempts, lockMs }) {
  const supabase = getSupabase();
  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('record_guardian_pin_failure', {
      p_guardian_id: id,
      p_max_attempts: maxAttempts,
      p_lockout_seconds: Math.max(1, Math.ceil(lockMs / 1000))
    });

    if (!error) {
      if (!data) return null;
      return {
        failedAttempts: data.pin_failed_attempts ?? 0,
        lockedUntil: data.pin_locked_until ?? null,
        locked: Boolean(data.locked)
      };
    }
    if (!isMissingRpcError(error)) {
      throwIfSupabaseError(error);
    }
  }

  for (let attempt = 0; attempt < MAX_CAS_RETRIES; attempt += 1) {
    const row = await findByIdWithSecrets(id);
    if (!row) return null;

    const now = Date.now();
    const existingLockMs = row.pin_locked_until ? Date.parse(row.pin_locked_until) : 0;
    if (Number.isFinite(existingLockMs) && existingLockMs > now) {
      return {
        failedAttempts: row.pin_failed_attempts ?? maxAttempts,
        lockedUntil: new Date(existingLockMs).toISOString(),
        locked: true
      };
    }

    const prevAttempts = row.pin_failed_attempts ?? 0;
    const prevExpired = row.pin_locked_until && existingLockMs <= now;
    const nextAttempts = (prevExpired ? 0 : prevAttempts) + 1;
    const locked = nextAttempts >= maxAttempts;
    const nextLockedUntil = locked ? new Date(now + lockMs).toISOString() : null;

    const { data, error } = await supabase
      .from('guardians')
      .update({
        pin_failed_attempts: nextAttempts,
        pin_locked_until: nextLockedUntil,
        updated_at: new Date(now).toISOString()
      })
      .eq('id', id)
      .eq('pin_failed_attempts', prevAttempts)
      .select('id')
      .maybeSingle();

    throwIfSupabaseError(error);
    if (data) {
      return {
        failedAttempts: nextAttempts,
        lockedUntil: nextLockedUntil,
        locked
      };
    }
  }

  const conflict = new Error('Concurrent PIN update conflict, please retry');
  conflict.status = 429;
  throw conflict;
}

/**
 * Updates a guardian's hashed parent PIN and clears any prior PIN lockout state.
 */
async function setPinHash(guardian, pinHash) {
  const query = getSupabase()
    .from('guardians')
    .update({
      pin_hash: pinHash,
      pin_failed_attempts: 0,
      pin_locked_until: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', guardian.id);

  // Two phones can finish setup concurrently. Only the first may fill an empty PIN.
  if (!guardian.pin_hash) query.is('pin_hash', null);
  else query.eq('updated_at', guardian.updated_at);
  const { data, error } = await query.select(PUBLIC_SELECT).maybeSingle();

  throwIfSupabaseError(error);
  return data ? toPublicGuardian(data) : null;
}

/**
 * Permanently deletes a guardian account (cascading to child profiles, sessions, etc.).
 */
async function removeById(id) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .delete()
    .eq('id', id)
    .select('id')
    .maybeSingle();

  throwIfSupabaseError(error);
  return Boolean(data);
}

module.exports = {
  findByEmail,
  findById,
  findByIdWithSecrets,
  findAuthState,
  createVerified,
  updateProfile,
  setPasswordHash,
  incrementTokenVersion,
  setPasswordResetToken,
  setPinLockState,
  recordPinFailure,
  setPinHash,
  removeById,
  toPublicGuardian
};
