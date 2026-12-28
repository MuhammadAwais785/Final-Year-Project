const express = require('express');
const access = require('../services/adminAccess');
const AdminAccount = require('../models/AdminAccount');
const { adminRequest, requireAdmin, permit, writeSession, logout } = require('../middleware/adminAuth');
const { createRateLimiter } = require('../middleware/rateLimit');
const wordRoutes = require('./adminWordRoutes');

const router = express.Router();
const byEmail = max => createRateLimiter({ max, keyGenerator: req => req.adminEmail });
const ipLimit = createRateLimiter({ max: 30 });

function requireEmail(req, res, next) {
  req.adminEmail = access.normalizeEmail(req.body?.email);
  if (!req.adminEmail) return res.status(400).json({ code: 'invalidEmail' });
  return next();
}

router.use(adminRequest);
router.use('/words', requireAdmin, permit('words.read'), wordRoutes);
router.use(express.json({ limit: '8kb' }));
router.post('/login', ipLimit, requireEmail, byEmail(10), async (req, res) => {
  const login = await access.signIn(req.adminEmail, req.body.password);
  if (!login) return res.status(401).json({ code: 'invalidLogin' });
  writeSession(res, login.token);
  res.json(login.user);
});

router.post('/forgot-password', ipLimit, requireEmail, byEmail(3), async (req, res) => {
  await access.sendCode(req.adminEmail, req.body.language);
  res.sendStatus(204);
});

router.post('/reset-password', ipLimit, requireEmail, byEmail(10), async (req, res) => {
  if (!access.validPassword(req.body.password)) {
    return res.status(400).json({ code: 'invalidPassword' });
  }
  if (!await access.resetPassword(req.adminEmail, req.body.code, req.body.password)) {
    return res.status(400).json({ code: 'invalidCode' });
  }
  res.sendStatus(204);
});

router.post('/logout', logout);
router.use(requireAdmin);
router.get('/session', (req, res) => res.json(req.admin));

router.get('/access-events', permit('access.read'), async (req, res) => {
  res.json(await AdminAccount.recentEvents());
});

router.use((req, res) => res.status(404).json({ code: 'notFound' }));
// Avoid passing malformed JSON bodies, email addresses or provider errors to
// the general server error logger.
router.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.parse.failed' || err.type === 'entity.too.large') {
    return res.status(400).json({ code: err.type === 'entity.too.large' ? 'invalidFile' : 'invalidRequest' });
  }
  console.error('Admin API unavailable', req.method, req.route?.path || 'request');
  res.status(503).json({ code: 'unavailable' });
});

module.exports = router;
