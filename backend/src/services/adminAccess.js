const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const AdminAccount = require('../models/AdminAccount');
const { sendAuthEmail } = require('./authEmail');

const SESSION_MS = 30 * 60 * 1000;
const CODE_MS = 15 * 60 * 1000;
const COST = 12;
const roles = new Map([
  ['admin', ['words.read', 'words.manage', 'access.read']],
  ['reviewer', ['words.read']]
]);

function profile(account) {
  const permissions = roles.get(account?.role);
  if (!permissions) return null;
  const expiresInMs = Date.parse(account.session_expires_at) - Date.now();
  if (!Number.isFinite(expiresInMs) || expiresInMs <= 0) return null;
  return {
    email: account.email, role: account.role, permissions,
    expiresAt: account.session_expires_at, expiresInMs
  };
}

function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '';
}

function validPassword(value) {
  // Reject overlong input instead of letting bcrypt truncate UTF-8 bytes.
  return typeof value === 'string' && Buffer.byteLength(value, 'utf8') <= 72 &&
    [...value].length >= 12 && !value.includes('\0') && /\S/.test(value);
}

function sessionDigest(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function codeDigest(email, code) {
  // Domain separation from parent verification and password recovery.
  return crypto.createHmac('sha256', process.env.JWT_SECRET)
    .update('silent-screen/admin-reset/v1\0').update(email).update('\0').update(code).digest('hex');
}

let placeholder;
async function signIn(email, password) {
  if (!email || !validPassword(password)) return null;
  const account = await AdminAccount.credentials(email);
  // Do the same password work when the address has no active admin password.
  placeholder ??= bcrypt.hash(crypto.randomBytes(32).toString('hex'), COST);
  const matches = await bcrypt.compare(password, account?.password_hash || await placeholder);
  if (!account?.password_hash || !matches) {
    if (account) await AdminAccount.recordFailedLogin(account.id);
    return null;
  }
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_MS).toISOString();
  const user = profile(await AdminAccount.startSession(account, sessionDigest(token), expiresAt));
  return user ? { token, user } : null;
}

async function sendCode(email, language) {
  if (!process.env.JWT_SECRET || !process.env.BREVO_API_KEY || !process.env.BREVO_SENDER_EMAIL) {
    throw new Error('Admin mail is not configured');
  }
  const code = String(crypto.randomInt(100000, 1000000));
  const account = await AdminAccount.requestReset(email, codeDigest(email, code),
    new Date(Date.now() + CODE_MS).toISOString());
  // The HTTP response never waits on the mail provider or reveals membership.
  if (account) {
    sendAuthEmail({ email, code, purpose: 'adminReset', language })
      .catch(() => console.error('Admin reset email delivery failed. Check the Brevo logs.'));
  }
}

async function resetPassword(email, code, password) {
  if (!email || typeof code !== 'string' || !/^\d{6}$/.test(code)) return false;
  const digest = codeDigest(email, code);
  return AdminAccount.completeReset(email, digest, await bcrypt.hash(password, COST));
}

module.exports = {
  SESSION_MS, profile, normalizeEmail, validPassword, sessionDigest, signIn, sendCode, resetPassword
};
