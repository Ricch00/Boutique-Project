const router = require('express').Router();
const {
  login,
  logout,
  me,
  updateTheme,
  updateLayout
} = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');
const rateLimit = require('express-rate-limit');
const {
  verifyMfaLogin,
  startMfaSetup,
  enableMfa,
  disableMfa,
  changePassword
} = require('../controllers/securityController');

const signInLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false
});

router.post('/login', signInLimiter, login);
router.post('/mfa/verify', signInLimiter, verifyMfaLogin);
router.post('/logout', logout);
router.use(authenticate);
router.get('/me', me);
router.put('/theme', updateTheme);
router.put('/layout', updateLayout);
router.post('/mfa/setup', startMfaSetup);
router.post('/mfa/enable', enableMfa);
router.post('/mfa/disable', disableMfa);
router.put('/password', changePassword);

module.exports = router;
