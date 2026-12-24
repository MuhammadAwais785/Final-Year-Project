const crypto = require('crypto');
const { promisify } = require('util');
const bcrypt = require('bcryptjs');

const pbkdf2 = promisify(crypto.pbkdf2);

// The client can compare revisions without receiving the stored PIN verifier.
function pinVersion(stored) {
  return crypto.createHash('sha256').update(stored).digest('hex').slice(0, 32);
}

// Keep verifying PINs that an older release already synced to the account.
async function matchesPin(pin, stored) {
  if (!stored.startsWith('mobile-v1:')) return bcrypt.compare(pin, stored);
  const [, iterations, salt, encoded] = stored.split(':');
  const derived = await pbkdf2(pin, salt, Number(iterations), 32, 'sha256');
  return bcrypt.compare(derived.toString('hex'), encoded);
}

module.exports = { matchesPin, pinVersion };
