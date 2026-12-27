const express = require('express');
const {
  register,
  login,
  logout,
  impersonateUser,
  signInNewUser,
} = require('../controllers/authController');
const { registerOrganization } = require('../controllers/organizationController');
const rateLimit = require('express-rate-limit');

const router = express.Router();

const { protect, authorize } = require('../middleware/auth');

// Not public: the caller chooses the role. Strict check, because authorize() also lets operation managers through
const adminOnly = (req, res, next) =>
  req.user.role === 'admin'
    ? next()
    : res.status(403).json({ success: false, message: 'Only admins can register accounts' });

router.post('/register', protect, adminOnly, register);
const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { success: false, message: 'Too many registrations from this network. Try again later.' },
});
router.post('/register-organization', signupLimiter, registerOrganization, signInNewUser);
// Slows down password guessing. Only failed attempts count, so signing in normally never hits it.
const failedLogins = (max, keyGenerator) => rateLimit({
  windowMs: 15 * 60 * 1000,
  max,
  keyGenerator,
  skipSuccessfulRequests: true,
  message: { success: false, message: 'Too many failed sign-in attempts. Try again in 15 minutes.' },
});
const perAccount = failedLogins(10, (req) => `${req.ip}|${String(req.body?.email || '').trim().toLowerCase()}`);
const perNetwork = failedLogins(100, (req) => req.ip);
router.post('/login', perNetwork, perAccount, login);
router.post('/logout', logout);
router.post('/impersonate', protect, authorize('admin'), impersonateUser);

module.exports = router;