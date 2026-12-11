const { getSupabase, throwIfSupabaseError, isMissingRpcError } = require('../config/db');

const MAX_CAS_RETRIES = 4;

const PUBLIC_SELECT = 'id, name, email, language, pin_hash, token_version, created_at, updated_at';

function toPublicGuardian(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    language: row.language,
    hasPin: Boolean(row.pin_hash)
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

/**
 * Inserts a new guardian record and returns the public guardian shape plus tokenVersion.
 */
async function create({ name, email, passwordHash, language }) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .insert({
      name: String(name || '').trim(),
      email: String(email || '').trim().toLowerCase(),
      password_hash: passwordHash,
      language: language || 'en',
      token_version: 1,
      pin_failed_attempts: 0
    })
    .select(PUBLIC_SELECT)
    .single();

  throwIfSupabaseError(error);
  return {
    guardian: toPublicGuardian(data),
    tokenVersion: data.token_version ?? 1
  };
}

/** Updates a pending account during a verification-code resend. */
async function updatePendingRegistration(id, { name, passwordHash, language }) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .update({ name, password_hash: passwordHash, language, updated_at: new Date().toISOString() })
    .eq('id', id)
    .select(PUBLIC_SELECT)
    .maybeSingle();
  throwIfSupabaseError(error);
  return data ? toPublicGuardian(data) : null;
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
async function setPinHash(id, pinHash) {
  const { data, error } = await getSupabase()
    .from('guardians')
    .update({
      pin_hash: pinHash,
      pin_failed_attempts: 0,
      pin_locked_until: null,
      updated_at: new Date().toISOString()
    })
    .eq('id', id)
    .select(PUBLIC_SELECT)
    .maybeSingle();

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
  create,
  updatePendingRegistration,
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
