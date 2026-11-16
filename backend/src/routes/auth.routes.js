const express = require('express');
const authController = require('../controllers/auth.controller');
const validate = require('../middlewares/validate.middleware');
const { authenticate } = require('../middlewares/auth.middleware');
const { createRateLimiter } = require('../middlewares/rateLimiter.middleware');
const {
  validateRegisterPassenger,
  validateRegisterDriver,
  validateLogin,
  validateRefreshToken,
  validateChangePassword
} = require('../validators/auth.validator');

const router = express.Router();

const loginRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: 'تم تجاوز الحد المسموح لمحاولات تسجيل الدخول، يرجى الانتظار والمحاولة لاحقاً'
});

router.post(
  '/register/passenger',
  validate(validateRegisterPassenger),
  authController.registerPassenger
);
router.post(
  '/register/driver',
  validate(validateRegisterDriver),
  authController.registerDriver
);
router.post('/login', loginRateLimiter, validate(validateLogin), authController.login);
router.post('/refresh', validate(validateRefreshToken), authController.refresh);
router.post('/logout', authenticate, authController.logout);
router.get('/me', authenticate, authController.getMe);
router.patch(
  '/password',
  authenticate,
  validate(validateChangePassword),
  authController.changePassword
);

module.exports = router;

