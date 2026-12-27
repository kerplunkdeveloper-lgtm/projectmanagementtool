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
router.post('/login', login);
router.post('/logout', logout);
router.post('/impersonate', protect, authorize('admin'), impersonateUser);

module.exports = router;