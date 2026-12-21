import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';

// Outside production the limits are raised: one person clicking around the app
// (several requests per page plus notification polling) must never be blocked.
const apiMax = env.isProduction ? env.rateLimit.max : Math.max(env.rateLimit.max, 5000);
const authMax = env.isProduction ? env.rateLimit.authMax : Math.max(env.rateLimit.authMax, 100);

const handler = (_req, res) =>
  res.status(429).json({ success: false, error: { message: 'Too many requests. Please try again later.' } });

/** Applied to every /api route. */
export const apiLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  limit: apiMax,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler,
  skip: () => env.isTest,
});

/**
 * Stricter limit for login, register and password-reset endpoints. Only failed
 * attempts count, so signing in and out repeatedly never locks anyone out.
 */
export const authLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  limit: authMax,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler,
  skip: () => env.isTest,
});
