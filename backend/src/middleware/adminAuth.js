const AdminAccount = require('../models/AdminAccount');
const access = require('../services/adminAccess');

const secure = process.env.NODE_ENV === 'production';
const cookieName = secure ? '__Secure-ss_admin' : 'ss_admin';
const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/api/admin' };

// Same-origin fetch sends our custom header. No cross-origin preflight
// is accepted, even if the mobile API permits other browser origins.
function adminRequest(req, res, next) {
  const origin = req.get('origin');
  const site = req.get('sec-fetch-site');
  const allowed = process.env.ADMIN_ORIGIN || req.protocol + '://' + req.get('host');
  if (req.get('x-silent-screen-admin') !== '1' ||
      (site && site !== 'same-origin') || (origin && origin !== allowed) ||
      (req.method === 'POST' && !req.is('application/json'))) {
    return res.status(403).json({ code: 'forbidden' });
  }
  return next();
}

function readSession(req) {
  const prefix = cookieName + '=';
  const part = (req.get('cookie') || '').split(';').map(item => item.trim())
    .find(item => item.startsWith(prefix));
  const token = part?.slice(prefix.length);
  return token && /^[a-f0-9]{64}$/.test(token) ? access.sessionDigest(token) : null;
}

function writeSession(res, token) {
  res.cookie(cookieName, token, { ...cookieOptions, maxAge: access.SESSION_MS });
}

async function logout(req, res) {
  const digest = readSession(req);
  if (digest) await AdminAccount.endSession(digest);
  res.clearCookie(cookieName, cookieOptions);
  res.sendStatus(204);
}

async function requireAdmin(req, res, next) {
  const digest = readSession(req);
  const user = digest && access.profile(await AdminAccount.session(digest));
  if (!user) return res.status(401).json({ code: 'sessionExpired' });
  req.admin = user;
  req.adminSession = digest;
  return next();
}

function permit(permission) {
  return (req, res, next) => req.admin?.permissions.includes(permission)
    ? next() : res.status(403).json({ code: 'forbidden' });
}

module.exports = { adminRequest, requireAdmin, permit, writeSession, logout };
