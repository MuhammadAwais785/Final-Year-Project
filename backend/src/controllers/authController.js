const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const Guardian = require('../models/Guardian');
const { badRequest } = require('../utils/httpError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_RE = /^\d{4}$/;
const NAME_MAX_LENGTH = 60;
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;
const PIN_MAX_ATTEMPTS = 5; // BR-34
const PIN_LOCK_MS = 5 * 60 * 1000; // BR-34
const RESET_CODE_TTL_MS = 15 * 60 * 1000;
const LANGUAGES = new Set(['en', 'ur']);
const PROFILE_UPDATE_KEYS = new Set(['name', 'language']);

let resetCodeNotifier = null;

/**
 * Configures a delivery handler (e.g., mailer or test hook) for password reset codes.
 */
function setResetCodeNotifier(handler) {
  resetCodeNotifier = typeof handler === 'function' ? handler : null;
}

function tokenFor(id, tokenVersion = 1) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is not configured');
  }
  return jwt.sign({ id, tv: tokenVersion }, process.env.JWT_SECRET, { expiresIn: '7d' });
}

function normalizeEmail(raw) {
  const email = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    throw badRequest('Please provide a valid email address');
  }
  return email;
}

function validatePassword(raw, fieldName = 'Password') {
  if (typeof raw !== 'string' || raw.length < PASSWORD_MIN_LENGTH || raw.length > PASSWORD_MAX_LENGTH) {
    throw badRequest(`${fieldName} must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`);
  }
  return raw;
}

function validatePin(raw, fieldName = 'PIN') {
  if (typeof raw !== 'string' || !PIN_RE.test(raw)) {
    throw badRequest(`${fieldName} must be exactly 4 digits`);
  }
  return raw;
}

function hashResetCode(code) {
  return crypto.createHash('sha256').update(String(code)).digest('hex');
}

function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

function getActivePinLock(guardian, now = Date.now()) {
  if (!guardian?.pin_locked_until) return null;
  const untilMs = Date.parse(guardian.pin_locked_until);
  if (!Number.isFinite(untilMs) || untilMs <= now) return null;
  return {
    lockedUntil: new Date(untilMs).toISOString(),
    retryAfterSeconds: Math.max(1, Math.ceil((untilMs - now) / 1000))
  };
}

async function handleFailedPinAttempt(guardian, now = Date.now()) {
  const activeLock = getActivePinLock(guardian, now);
  if (activeLock) {
    return {
      status: 429,
      body: {
        valid: false,
        locked: true,
        attemptsLeft: 0,
        ...activeLock,
        message: 'Too many incorrect PIN attempts. Try again in 5 minutes.'
      }
    };
  }

  const outcome = await Guardian.recordPinFailure(guardian.id, {
    maxAttempts: PIN_MAX_ATTEMPTS,
    lockMs: PIN_LOCK_MS
  });

  if (!outcome) {
    return {
      status: 401,
      body: { message: 'Session is no longer valid' }
    };
  }

  if (outcome.locked) {
    const lockedUntilMs = outcome.lockedUntil ? Date.parse(outcome.lockedUntil) : now + PIN_LOCK_MS;
    const retryAfterSeconds = Number.isFinite(lockedUntilMs)
      ? Math.max(1, Math.ceil((lockedUntilMs - now) / 1000))
      : Math.ceil(PIN_LOCK_MS / 1000);

    return {
      status: 429,
      body: {
        valid: false,
        locked: true,
        attemptsLeft: 0,
        lockedUntil: outcome.lockedUntil,
        retryAfterSeconds,
        message: 'Too many incorrect PIN attempts. Try again in 5 minutes.'
      }
    };
  }

  return {
    status: 401,
    body: {
      valid: false,
      locked: false,
      attemptsLeft: Math.max(0, PIN_MAX_ATTEMPTS - outcome.failedAttempts),
      message: 'Incorrect PIN'
    }
  };
}

async function register(req, res) {
  const { name, email, password, language } = req.body || {};

  const trimmedName = typeof name === 'string' ? name.trim() : '';
  if (!trimmedName || trimmedName.length > NAME_MAX_LENGTH) {
    throw badRequest(`Name is required and must be ${NAME_MAX_LENGTH} characters or fewer`);
  }

  const normalizedEmail = normalizeEmail(email);
  validatePassword(password);

  const normalizedLang = language === undefined ? 'en' : language;
  if (!LANGUAGES.has(normalizedLang)) {
    throw badRequest("Language must be 'en' or 'ur'");
  }

  const exists = await Guardian.findByEmail(normalizedEmail);
  if (exists) {
    return res.status(409).json({ message: 'Email is already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const { guardian, tokenVersion } = await Guardian.create({
    name: trimmedName,
    email: normalizedEmail,
    passwordHash,
    language: normalizedLang
  });

  return res.status(201).json({ token: tokenFor(guardian.id, tokenVersion), guardian });
}

async function login(req, res) {
  const { email, password } = req.body || {};
  const normalizedEmail = normalizeEmail(email);

  if (typeof password !== 'string' || password.length === 0) {
    throw badRequest('Password is required');
  }

  const guardian = await Guardian.findByEmail(normalizedEmail);
  if (!guardian || !(await bcrypt.compare(password, guardian.password_hash))) {
    return res.status(401).json({ message: 'Invalid email or password' });
  }

  return res.json({
    token: tokenFor(guardian.id, guardian.token_version ?? 1),
    guardian: Guardian.toPublicGuardian(guardian)
  });
}

/**
 * Revokes the current guardian's JWTs across sessions by incrementing token_version.
 */
async function logout(req, res) {
  await Guardian.incrementTokenVersion(req.guardianId);
  return res.json({ loggedOut: true });
}

/**
 * Issues a fresh JWT bound to the guardian's current token_version without disrupting in-flight calls.
 */
async function refresh(req, res) {
  const guardian = await Guardian.findById(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }
  const authState = await Guardian.findAuthState(guardian.id);
  const currentVersion = authState?.token_version ?? req.tokenPayload?.tv ?? 1;
  return res.json({
    token: tokenFor(guardian.id, currentVersion),
    guardian
  });
}

async function me(req, res) {
  const guardian = await Guardian.findById(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }
  return res.json({ guardian });
}

/**
 * Updates the guardian's name and/or preferred UI language.
 */
async function updateMe(req, res) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw badRequest('Update payload must be an object');
  }

  for (const key of Object.keys(body)) {
    if (!PROFILE_UPDATE_KEYS.has(key)) {
      throw badRequest(`Field '${key}' cannot be updated`);
    }
  }

  const updates = {};
  if (body.name !== undefined) {
    const trimmed = typeof body.name === 'string' ? body.name.trim() : '';
    if (!trimmed || trimmed.length > NAME_MAX_LENGTH) {
      throw badRequest(`Name is required and must be ${NAME_MAX_LENGTH} characters or fewer`);
    }
    updates.name = trimmed;
  }

  if (body.language !== undefined) {
    if (!LANGUAGES.has(body.language)) {
      throw badRequest("Language must be 'en' or 'ur'");
    }
    updates.language = body.language;
  }

  if (Object.keys(updates).length === 0) {
    throw badRequest('At least one field (name or language) is required');
  }

  const guardian = await Guardian.updateProfile(req.guardianId, updates);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }
  return res.json({ guardian });
}

/**
 * Changes the guardian's login password after verifying their current password,
 * revoking older JWTs and returning a refreshed session token.
 */
async function changePassword(req, res) {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    throw badRequest('Current password is required');
  }
  validatePassword(newPassword, 'New password');

  const guardian = await Guardian.findByIdWithSecrets(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }

  const matches = await bcrypt.compare(currentPassword, guardian.password_hash);
  if (!matches) {
    return res.status(401).json({ message: 'Current password is incorrect' });
  }

  const nextHash = await bcrypt.hash(newPassword, 12);
  const nextVersion = await Guardian.setPasswordHash(guardian.id, nextHash);
  return res.json({
    message: 'Password updated',
    token: tokenFor(guardian.id, nextVersion ?? ((guardian.token_version ?? 1) + 1))
  });
}

/**
 * Issues a time-limited password reset code without revealing account existence.
 */
async function forgotPassword(req, res) {
  const normalizedEmail = normalizeEmail(req.body?.email);
  const guardian = await Guardian.findByEmail(normalizedEmail);

  if (guardian) {
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MS).toISOString();
    await Guardian.setPasswordResetToken(guardian.id, hashResetCode(code), expiresAt);

    if (resetCodeNotifier) {
      await resetCodeNotifier({
        guardianId: guardian.id,
        email: guardian.email,
        language: guardian.language,
        code,
        expiresAt
      });
    } else if (process.env.NODE_ENV === 'development') {
      console.log(`[Auth] Password reset code for ${guardian.email}: ${code} (expires ${expiresAt})`);
    }
  }

  return res.json({
    message: 'If an account matches that email, a password reset code has been sent.'
  });
}

/**
 * Resets a guardian's password using a single-use reset code and revokes all active JWTs.
 */
async function resetPassword(req, res) {
  const { email, code, newPassword } = req.body || {};
  const normalizedEmail = normalizeEmail(email);
  const normalizedCode = typeof code === 'string' ? code.trim() : '';
  if (!normalizedCode) {
    throw badRequest('Reset code is required');
  }
  validatePassword(newPassword, 'New password');

  const guardian = await Guardian.findByEmail(normalizedEmail);
  const expiresMs = guardian?.password_reset_expires_at ? Date.parse(guardian.password_reset_expires_at) : 0;
  const incomingHash = hashResetCode(normalizedCode);

  if (
    !guardian ||
    !guardian.password_reset_hash ||
    !Number.isFinite(expiresMs) ||
    expiresMs <= Date.now() ||
    !safeEqualHex(guardian.password_reset_hash, incomingHash)
  ) {
    return res.status(400).json({ message: 'Invalid or expired reset code' });
  }

  const nextHash = await bcrypt.hash(newPassword, 12);
  await Guardian.setPasswordHash(guardian.id, nextHash);
  return res.json({ message: 'Password has been reset' });
}

/**
 * Permanently deletes the guardian account after password confirmation.
 */
async function deleteMe(req, res) {
  const { password } = req.body || {};
  if (typeof password !== 'string' || password.length === 0) {
    throw badRequest('Password is required to delete your account');
  }

  const guardian = await Guardian.findByIdWithSecrets(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }

  const matches = await bcrypt.compare(password, guardian.password_hash);
  if (!matches) {
    return res.status(401).json({ message: 'Incorrect password' });
  }

  await Guardian.removeById(guardian.id);
  return res.json({ deleted: true });
}

/**
 * Sets or changes the guardian's 4-digit parent PIN (BR-34).
 */
async function setPin(req, res) {
  const { pin, currentPin, password } = req.body || {};
  const validPin = validatePin(pin);

  const guardian = await Guardian.findByIdWithSecrets(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }

  if (guardian.pin_hash) {
    const activeLock = getActivePinLock(guardian);
    const verifiedWithPassword = typeof password === 'string' && password.length > 0
      ? await bcrypt.compare(password, guardian.password_hash)
      : false;

    if (!verifiedWithPassword) {
      if (activeLock) {
        return res.status(429).json({
          locked: true,
          ...activeLock,
          message: 'Too many incorrect PIN attempts. Use your account password or wait 5 minutes.'
        });
      }

      const verifiedWithPin = typeof currentPin === 'string' && PIN_RE.test(currentPin)
        ? await bcrypt.compare(currentPin, guardian.pin_hash)
        : false;

      if (!verifiedWithPin) {
        if (typeof currentPin === 'string' && PIN_RE.test(currentPin)) {
          const failure = await handleFailedPinAttempt(guardian);
          if (failure.status === 429) return res.status(429).json(failure.body);
        }
        return res.status(401).json({ message: 'Current PIN or account password is required to change your PIN' });
      }
    }
  }

  const pinHash = await bcrypt.hash(validPin, 12);
  const updated = await Guardian.setPinHash(guardian.id, pinHash);
  return res.json({ guardian: updated });
}

/**
 * Verifies a 4-digit parent PIN with per-account 5-attempt / 5-minute lockout (BR-34).
 */
async function verifyPin(req, res) {
  const validPin = validatePin(req.body?.pin);
  const guardian = await Guardian.findByIdWithSecrets(req.guardianId);
  if (!guardian) {
    return res.status(401).json({ message: 'Session is no longer valid' });
  }
  if (!guardian.pin_hash) {
    return res.status(404).json({ message: 'Parent PIN is not set' });
  }

  const activeLock = getActivePinLock(guardian);
  if (activeLock) {
    return res.status(429).json({
      valid: false,
      locked: true,
      attemptsLeft: 0,
      ...activeLock,
      message: 'Too many incorrect PIN attempts. Try again in 5 minutes.'
    });
  }

  const matches = await bcrypt.compare(validPin, guardian.pin_hash);
  if (!matches) {
    const failure = await handleFailedPinAttempt(guardian);
    return res.status(failure.status).json(failure.body);
  }

  if ((guardian.pin_failed_attempts || 0) > 0 || guardian.pin_locked_until) {
    await Guardian.setPinLockState(guardian.id, { failedAttempts: 0, lockedUntil: null });
  }

  return res.json({ valid: true });
}

module.exports = {
  PIN_MAX_ATTEMPTS,
  PIN_LOCK_MS,
  setResetCodeNotifier,
  register,
  login,
  logout,
  refresh,
  me,
  updateMe,
  changePassword,
  forgotPassword,
  resetPassword,
  deleteMe,
  setPin,
  verifyPin
};
