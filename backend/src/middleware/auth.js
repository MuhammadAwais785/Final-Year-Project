const jwt = require('jsonwebtoken');
const Guardian = require('../models/Guardian');

function extractBearerToken(headerValue) {
  if (typeof headerValue !== 'string') return '';
  const match = headerValue.trim().match(/^Bearer\s+(\S+)$/i);
  return match ? match[1] : '';
}

async function requireAuth(req, res, next) {
  const token = extractBearerToken(req.headers.authorization);
  if (!token) return res.status(401).json({ message: 'Authentication required' });

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  if (!payload?.id) {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }

  // Enforce server-side session revocation (logout, password change/reset, account deletion).
  if (typeof payload.tv === 'number') {
    const authState = await Guardian.findAuthState(payload.id);
    if (!authState || (authState.token_version ?? 1) !== payload.tv) {
      return res.status(401).json({ message: 'Session is no longer valid' });
    }
  }

  req.guardianId = payload.id;
  req.tokenPayload = payload;
  return next();
}

module.exports = { requireAuth, extractBearerToken };
