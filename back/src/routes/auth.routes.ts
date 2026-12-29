import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import * as authController from '../controllers/auth.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validate.middleware';
import {
  loginSchema,
  modeSchema,
  telegramLinkSchema,
  logoutSchema,
  refreshTokenSchema,
  registerSchema,
  telegramAuthSchema,
} from '../validators/auth.validator';

const router = Router();

const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    success: false,
    error: {
      code: 'TOO_MANY_REQUESTS',
      message: 'Too many authentication attempts. Please try again later.',
    },
  },
});

router.post('/register', authRateLimiter, validate(registerSchema), authController.register);
router.post('/login', authRateLimiter, validate(loginSchema), authController.login);
router.post('/refresh', authRateLimiter, validate(refreshTokenSchema), authController.refresh);
router.post('/logout', validate(logoutSchema), authController.logout);
router.post('/telegram', authRateLimiter, validate(telegramAuthSchema), authController.telegramAuth);
router.post('/telegram/link', authRateLimiter, validate(telegramLinkSchema), authController.linkTelegram);
router.post('/mode', authMiddleware, validate(modeSchema), authController.changeMode);
router.get('/me', authMiddleware, authController.me);

export default router;
