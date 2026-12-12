import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  changePassword,
  forgotPassword,
  getMe,
  login,
  logout,
  refreshSession,
  register,
  resetPassword,
  updateProfile,
} from '../controllers/authController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
} from '../validators/authValidators.js';

const authBruteForceLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts. Please try again later.',
  },
});

const sessionLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many session requests. Please try again shortly.',
  },
});

const router = Router();

router.post('/register', authBruteForceLimiter, validate(registerSchema), register);
router.post('/login', authBruteForceLimiter, validate(loginSchema), login);
router.post('/refresh', sessionLimiter, refreshSession);
router.post('/forgot-password', authBruteForceLimiter, validate(forgotPasswordSchema), forgotPassword);
router.post('/reset-password', authBruteForceLimiter, validate(resetPasswordSchema), resetPassword);

router.post('/logout', sessionLimiter, logout);
router.get('/me', authenticate, getMe);
router.put('/profile', authenticate, validate(updateProfileSchema), updateProfile);
router.put('/change-password', authenticate, validate(changePasswordSchema), changePassword);

export default router;
