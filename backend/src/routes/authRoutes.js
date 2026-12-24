const router = require('express').Router();
const {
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
  syncPin,
  verifyPin
} = require('../controllers/authController');
const { requireAuth } = require('../middleware/auth');
const { createRateLimiter } = require('../middleware/rateLimit');

const authLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'Too many authentication attempts, please try again later'
});

const registrationLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => typeof req.body?.email === 'string'
    ? req.body.email.trim().toLowerCase().slice(0, 254) : 'unknown',
  message: 'Too many signup requests for this email, please try again later'
});

const forgotLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  keyGenerator: (req) => `${req.ip || 'unknown'}:${String(req.body?.email || '').trim().toLowerCase()}`,
  message: 'Too many password reset requests, please try again later'
});

const resetVerifyLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  keyGenerator: (req) => `${req.ip || 'unknown'}:${String(req.body?.email || '').trim().toLowerCase()}`,
  message: 'Too many verification requests, please try again later'
});

const origReset = authLimiter.reset;
authLimiter.reset = () => {
  origReset();
  registrationLimiter.reset();
  forgotLimiter.reset();
  resetVerifyLimiter.reset();
};

router.post('/register', authLimiter, registrationLimiter, register);
router.post('/login', authLimiter, login);
router.post('/verify-email', resetVerifyLimiter, verifyEmail);
router.post('/logout', requireAuth, logout);
router.post('/refresh', requireAuth, authLimiter, refresh);
router.post('/forgot-password', forgotLimiter, forgotPassword);
router.post('/reset-password', resetVerifyLimiter, resetPassword);
router.get('/me', requireAuth, me);
router.patch('/me', requireAuth, updateMe);
router.delete('/me', requireAuth, authLimiter, deleteMe);
router.post('/change-password', requireAuth, authLimiter, changePassword);
router.put('/pin', requireAuth, authLimiter, setPin);
router.put('/pin/sync', requireAuth, authLimiter, syncPin);
router.post('/pin/verify', requireAuth, authLimiter, verifyPin);

module.exports = router;
module.exports.authLimiter = authLimiter;
module.exports.forgotLimiter = forgotLimiter;
module.exports.resetVerifyLimiter = resetVerifyLimiter;
