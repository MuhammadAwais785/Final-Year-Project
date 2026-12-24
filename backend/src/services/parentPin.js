const crypto = require('crypto');
const { promisify } = require('util');
const bcrypt = require('bcryptjs');
const { badRequest } = require('../utils/httpError');

const pbkdf2 = promisify(crypto.pbkdf2);

// The client can compare revisions without receiving the stored PIN verifier.
function pinVersion(stored) {
  return crypto.createHash('sha256').update(stored).digest('hex').slice(0, 32);
}

// Offline setup persists only the mobile PBKDF2 record. Apply the same server-side
// bcrypt cost as online setup, without requiring the phone to save the digits.
async function hashOfflinePin({ salt, hash, c }) {
  if (typeof salt !== 'string' || !/^[a-z0-9]{5,16}-[a-z0-9]{1,24}$/.test(salt) ||
      typeof hash !== 'string' || !/^[a-f0-9]{64}$/.test(hash) ||
      (c !== 500 && c !== 10000)) {
    throw badRequest('Invalid offline PIN record');
  }
  return `mobile-v1:${c}:${salt}:${await bcrypt.hash(hash, 12)}`;
}

async function matchesPin(pin, stored) {
  if (!stored.startsWith('mobile-v1:')) return bcrypt.compare(pin, stored);
  const [, iterations, salt, encoded] = stored.split(':');
  const derived = await pbkdf2(pin, salt, Number(iterations), 32, 'sha256');
  return bcrypt.compare(derived.toString('hex'), encoded);
}

module.exports = { hashOfflinePin, matchesPin, pinVersion };
