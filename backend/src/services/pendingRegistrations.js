const crypto = require('crypto');
const { httpError } = require('../utils/httpError');

// One Node process owns the short-lived signup requests. A restart requires a resend.
const TTL_MS = 15 * 60 * 1000;
const MAX_PENDING = 5000;
const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60 * 1000;
const pending = new Map();
const busy = new Set();
const otpKey = crypto.randomBytes(32);

function digest(id, code) {
  return crypto.createHmac('sha256', otpKey).update(id).update(code).digest();
}

function discard(email) {
  const entry = pending.get(email);
  if (entry) clearTimeout(entry.timer);
  pending.delete(email);
}

// Serialize delivery and confirmation for the same address, including the database write.
async function withRegistration(email, action) {
  if (busy.has(email)) throw httpError(429, 'A signup request is already in progress');
  busy.add(email);
  try {
    let entry = pending.get(email);
    const now = Date.now();
    if (entry && entry.expiresAt <= now) {
      discard(email);
      entry = undefined;
    }
    if (entry?.lockedUntil > now) {
      throw httpError(429, 'Too many incorrect codes. Try again in 5 minutes.');
    }
    return await action(entry);
  } finally {
    busy.delete(email);
  }
}

async function issue(details, deliver) {
  const { email } = details;
  return withRegistration(email, async (previous) => {
    if (!previous && pending.size + busy.size > MAX_PENDING) {
      throw httpError(503, 'Please try signing up again later');
    }
    const id = crypto.randomUUID();
    let code;
    do {
      code = String(crypto.randomInt(100000, 1000000));
    } while (previous && crypto.timingSafeEqual(previous.hash, digest(previous.id, code)));

    // Keep the previous code usable if Brevo rejects a resend.
    await deliver(code);
    discard(email);
    const timer = setTimeout(discard, TTL_MS, email);
    timer.unref();
    pending.set(email, {
      id, details, hash: digest(id, code), expiresAt: Date.now() + TTL_MS,
      failures: 0, lockedUntil: 0, timer
    });
    return id;
  });
}

async function confirm({ email, registrationId, code }, save) {
  return withRegistration(email, async (entry) => {
    // Older mobile builds only send email and code. New builds also bind the form to its request.
    if (!entry || (registrationId !== undefined && registrationId !== entry.id)) {
      throw httpError(400, 'Invalid or expired verification code');
    }
    if (!crypto.timingSafeEqual(entry.hash, digest(entry.id, code))) {
      entry.failures += 1;
      if (entry.failures >= MAX_FAILURES) {
        entry.failures = 0;
        entry.lockedUntil = Date.now() + LOCK_MS;
        throw httpError(429, 'Too many incorrect codes. Try again in 5 minutes.');
      }
      throw httpError(400, 'Invalid or expired verification code');
    }
    // A transient database failure leaves the code available until its original expiry.
    try {
      await save(entry.details);
    } catch (err) {
      if (err.status === 409) discard(email);
      throw err;
    }
    discard(email);
  });
}

module.exports = { issue, confirm };
