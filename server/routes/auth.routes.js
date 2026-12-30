import { Router } from 'express';
import { body } from 'express-validator';
import * as auth from '../controllers/auth.controller.js';
import * as profile from '../controllers/profile.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { authLimiter, emailIpLimiter, loginAccountLimiter, resetAccountLimiter } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { email, password, text } from '../validators/common.js';

export const authRouter = Router();

authRouter.post('/register', authLimiter, emailIpLimiter, validate([
  text('name', { max: 100, min: 2 }),
  email(),
  password(),
]), auth.register);

authRouter.post('/login', authLimiter, loginAccountLimiter, validate([
  email(),
  body('password').isString().notEmpty().withMessage('Password is required'),
]), auth.login);

authRouter.post('/logout', auth.logout);
authRouter.get('/me', requireAuth, auth.me);

authRouter.post('/forgot-password', authLimiter, emailIpLimiter, resetAccountLimiter, validate([email()]), auth.forgotPassword);

authRouter.post('/reset-password', authLimiter, validate([
  body('token').isString().matches(/^[a-f0-9]{64}$/).withMessage('Invalid reset link'),
  password(),
]), auth.resetPassword);

export const profileRouter = Router();
profileRouter.use(requireAuth);

profileRouter.get('/', profile.getProfile);
profileRouter.put('/', validate([
  text('name', { max: 100, min: 2, optional: true }),
  email().optional(),
  body('currency').optional().isIn(['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY']).withMessage('Unsupported currency'),
  body('theme').optional().isIn(['light', 'dark', 'system']).withMessage('Invalid theme'),
  body('monthly_income_target').optional({ values: 'null' })
    .customSanitizer((v) => (v === '' ? null : typeof v === 'number' ? String(v) : v))
    .custom((v) => v === null || /^\d{1,10}(\.\d{1,2})?$/.test(v)).withMessage('Enter a valid amount'),
]), profile.updateProfile);

profileRouter.put('/password', validate([
  body('current_password').isString().notEmpty().withMessage('Enter your current password'),
  password('new_password'),
]), profile.changePassword);

profileRouter.delete('/', validate([
  body('password').isString().notEmpty().withMessage('Enter your password to confirm'),
]), profile.deleteAccount);
