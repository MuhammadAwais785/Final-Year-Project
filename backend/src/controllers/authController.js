const crypto = require('crypto');
const dns = require('dns').promises;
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
const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const EMAIL_VERIFY_TTL_MS = 15 * 60 * 1000;
const LANGUAGES = new Set(['en', 'ur']);
const PROFILE_UPDATE_KEYS = new Set(['name', 'language']);
const loginFailures = new Map();
const otpFailures = new Map();
const DISPOSABLE_DOMAINS = new Set([
  '10minutemail.com', 'dispostable.com', 'fakeinbox.com', 'guerrillamail.com',
  'mailinator.com', 'sharklasers.com', 'temp-mail.org', 'tempmail.com',
  'throwawaymail.com', 'yopmail.com', 'example.com', 'example.net', 'example.org',
  'test.com', 'invalid', 'localhost'
]);

let resetCodeNotifier = null;
let emailVerificationNotifier = null;

/**
 * Configures a delivery handler (e.g., mailer or test hook) for password reset codes.
 */
function setResetCodeNotifier(handler) {
  resetCodeNotifier = typeof handler === 'function' ? handler : null;
}

function setEmailVerificationNotifier(handler) {
  emailVerificationNotifier = typeof handler === 'function' ? handler : null;
}

async function deliverEmailCode({ email, code, purpose, language }) {
  const notifier = purpose === 'verification' ? emailVerificationNotifier : resetCodeNotifier;
  if (notifier) return notifier({ email, code, purpose, language });
  if (process.env.BREVO_API_KEY) {
    const subject = purpose === 'verification' ? 'Verify your Silent Screen account' : 'Reset your Silent Screen password';
    const response = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: process.env.BREVO_SENDER_NAME || 'Silent Screen', email: process.env.BREVO_SENDER_EMAIL },
        to: [{ email }], subject,
        textContent: `Your ${purpose === 'verification' ? 'verification' : 'password reset'} code is ${code}. It expires in 15 minutes.`
      })
    });
    if (!response.ok) throw new Error(`Brevo email delivery failed (${response.status})`);
    return;
  }
  if (process.env.NODE_ENV === 'development') {
    console.log(`[Auth] ${purpose} code for ${email}: ${code}`);
    return;
  }
  throw new Error('Email delivery is not configured (BREVO_API_KEY)');
}

function ensureEmailDeliveryConfigured() {
  if (emailVerificationNotifier || resetCodeNotifier || process.env.NODE_ENV === 'development') return;
  if (!process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) {
    throw new Error('BREVO_API_KEY and BREVO_SENDER_EMAIL must be configured');
  }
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
  const domain = email.split('@')[1];
  if (process.env.NODE_ENV !== 'test' &&
      (DISPOSABLE_DOMAINS.has(domain) || /\.(test|invalid|localhost|local)$/.test(domain))) {
    throw badRequest('Please use a real email address');
  }
  return email;
}

async function validateEmailDomain(email) {
  if (process.env.NODE_ENV === 'test') return;
  const domain = email.split('@')[1];
  try {
    const records = await dns.resolveMx(domain);
    if (!records.length) throw new Error('No mail exchangers');
  } catch {
    throw badRequest('This email domain cannot receive email');
  }
}

function validatePassword(raw, fieldName = 'Password') {
  if (typeof raw !== 'string' || raw.length < PASSWORD_MIN_LENGTH || raw.length > PASSWORD_MAX_LENGTH) {
    throw badRequest(`${fieldName} must be between ${PASSWORD_MIN_LENGTH} and ${PASSWORD_MAX_LENGTH} characters`);
  }
  if (!/[a-z]/.test(raw) || !/[A-Z]/.test(raw) || !/\d/.test(raw) || !/[^A-Za-z0-9]/.test(raw)) {
    throw badRequest(`${fieldName} must include an uppercase letter, a lowercase letter, a number, and a symbol`);
  }
  return raw;
}

function getAttemptLock(store, key, now = Date.now()) {
  const entry = store.get(key);
  if (!entry) return null;
  if (entry.lockedUntil && entry.lockedUntil > now) return entry;
  if ((entry.expiresAt && entry.expiresAt <= now) || (entry.lockedUntil && entry.lockedUntil <= now)) {
    store.delete(key);
    return null;
  }
  return entry;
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
  await validateEmailDomain(normalizedEmail);
  if (process.env.NODE_ENV !== 'test') ensureEmailDeliveryConfigured();

  const normalizedLang = language === undefined ? 'en' : language;
  if (!LANGUAGES.has(normalizedLang)) {
    throw badRequest("Language must be 'en' or 'ur'");
  }

  const exists = await Guardian.findByEmail(normalizedEmail);
  if (exists && !String(exists.password_reset_hash || '').startsWith('verify:')) {
    return res.status(409).json({ message: 'Email is already registered' });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  let guardian;
  if (exists) {
    const updated = await Guardian.updatePendingRegistration(exists.id, {
      name: trimmedName, passwordHash, language: normalizedLang
    });
    guardian = updated;
  } else {
    ({ guardian } = await Guardian.create({
      name: trimmedName, email: normalizedEmail, passwordHash, language: normalizedLang
    }));
  }
  if (process.env.NODE_ENV === 'test') {
    return res.status(201).json({ token: tokenFor(guardian.id), guardian });
  }
  const code = String(crypto.randomInt(100000, 1000000));
  await Guardian.setPasswordResetToken(guardian.id, `verify:${hashResetCode(code)}`, new Date(Date.now() + EMAIL_VERIFY_TTL_MS).toISOString());
  otpFailures.delete(normalizedEmail);
  await deliverEmailCode({ email: normalizedEmail, code, purpose: 'verification', language: normalizedLang });
  return res.status(201).json({ verificationRequired: true, email: normalizedEmail, message: 'Check your email for a verification code.' });
}

async function login(req, res) {
  const { email, password } = req.body || {};
  const normalizedEmail = normalizeEmail(email);
  const attemptState = getAttemptLock(loginFailures, normalizedEmail);
  if (attemptState?.lockedUntil) return res.status(429).json({ message: 'Too many failed sign-in attempts. Try again in 5 minutes.' });

  if (typeof password !== 'string' || password.length === 0) {
    throw badRequest('Password is required');
  }

  const guardian = await Guardian.findByEmail(normalizedEmail);
  if (!guardian || !(await bcrypt.compare(password, guardian.password_hash))) {
    const failed = (attemptState?.attempts || 0) + 1;
    loginFailures.set(normalizedEmail, failed >= LOGIN_MAX_ATTEMPTS
      ? { attempts: failed, lockedUntil: Date.now() + LOGIN_LOCK_MS }
      : { attempts: failed, expiresAt: Date.now() + LOGIN_LOCK_MS });
    if (failed >= LOGIN_MAX_ATTEMPTS) {
      return res.status(429).json({ message: 'Too many failed sign-in attempts. Try again in 5 minutes.' });
    }
    return res.status(401).json({ message: 'Invalid email or password' });
  }
  if (String(guardian.password_reset_hash || '').startsWith('verify:')) {
    return res.status(403).json({ message: 'Please verify your email before signing in' });
  }
  loginFailures.delete(normalizedEmail);

  return res.json({
    token: tokenFor(guardian.id, guardian.token_version ?? 1),
    guardian: Guardian.toPublicGuardian(guardian)
  });
}

async function verifyEmail(req, res) {
  const email = normalizeEmail(req.body?.email);
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) throw badRequest('Verification code must be exactly 6 digits');
  const lock = getAttemptLock(otpFailures, email);
  if (lock?.lockedUntil) return res.status(429).json({ message: 'Too many incorrect codes. Request another code later.' });
  const guardian = await Guardian.findByEmail(email);
  const expiresMs = guardian?.password_reset_expires_at ? Date.parse(guardian.password_reset_expires_at) : 0;
  const verificationHash = String(guardian?.password_reset_hash || '').replace(/^verify:/, '');
  if (!guardian || !String(guardian.password_reset_hash || '').startsWith('verify:') || !Number.isFinite(expiresMs) || expiresMs <= Date.now() ||
      !safeEqualHex(verificationHash, hashResetCode(code))) {
    const attempts = (lock?.attempts || 0) + 1;
    otpFailures.set(email, attempts >= OTP_MAX_ATTEMPTS
      ? { attempts, lockedUntil: Date.now() + LOGIN_LOCK_MS }
      : { attempts, expiresAt: Math.max(expiresMs, Date.now() + EMAIL_VERIFY_TTL_MS) });
    return res.status(attempts >= OTP_MAX_ATTEMPTS ? 429 : 400).json({ message: 'Invalid or expired verification code' });
  }
  otpFailures.delete(email);
  await Guardian.setPasswordResetToken(guardian.id, null, null);
  return res.json({ verified: true });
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

  if (guardian && !String(guardian.password_reset_hash || '').startsWith('verify:')) {
    const code = String(crypto.randomInt(100000, 1000000));
    const expiresAt = new Date(Date.now() + RESET_CODE_TTL_MS).toISOString();
    if (resetCodeNotifier) {
      await resetCodeNotifier({ guardianId: guardian.id, email: guardian.email, language: guardian.language, code, expiresAt });
    } else {
      await deliverEmailCode({ email: guardian.email, code, purpose: 'reset', language: guardian.language });
    }
    await Guardian.setPasswordResetToken(guardian.id, `reset:${hashResetCode(code)}`, expiresAt);
    otpFailures.delete(`reset:${normalizedEmail}`);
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

  const priorFailures = getAttemptLock(otpFailures, `reset:${normalizedEmail}`);
  if (priorFailures?.lockedUntil) return res.status(429).json({ message: 'Too many incorrect reset codes. Try again later.' });

  const guardian = await Guardian.findByEmail(normalizedEmail);
  const expiresMs = guardian?.password_reset_expires_at ? Date.parse(guardian.password_reset_expires_at) : 0;
  const incomingHash = hashResetCode(normalizedCode);

  if (
    !guardian ||
    !String(guardian.password_reset_hash || '').startsWith('reset:') ||
    !Number.isFinite(expiresMs) ||
    expiresMs <= Date.now() ||
    !safeEqualHex(String(guardian.password_reset_hash || '').replace(/^reset:/, ''), incomingHash)
  ) {
    const attempts = (priorFailures?.attempts || 0) + 1;
    otpFailures.set(`reset:${normalizedEmail}`, attempts >= OTP_MAX_ATTEMPTS
      ? { attempts, lockedUntil: Date.now() + LOGIN_LOCK_MS }
      : { attempts, expiresAt: Date.now() + RESET_CODE_TTL_MS });
    return res.status(attempts >= OTP_MAX_ATTEMPTS ? 429 : 400).json({ message: 'Invalid or expired reset code' });
  }

  otpFailures.delete(`reset:${normalizedEmail}`);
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
  setEmailVerificationNotifier,
  register,
  login,
  verifyEmail,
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
