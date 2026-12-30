import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { isLocalRequest } from '../utils/requestOrigin.js';

// Outside production the limits are raised: one person clicking around the app
// (several requests per page plus notification polling) must never be blocked.
// Relaxed limits only for requests from this machine in development; anything that
// arrives through a proxy or tunnel always gets the configured (production) limits.
const relaxed = (req) => !env.isProduction && isLocalRequest(req);
const apiMax = (req) => (relaxed(req) ? Math.max(env.rateLimit.max, 5000) : env.rateLimit.max);
const authMax = (req) => (relaxed(req) ? Math.max(env.rateLimit.authMax, 100) : env.rateLimit.authMax);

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

/**
 * Failed sign-ins per account, whatever the client IP. Behind a proxy or tunnel
 * every visitor can share one IP (or a spoofed one), so this is what actually
 * stops password guessing against a single account.
 */
export const loginAccountLimiter = rateLimit({
  windowMs: env.rateLimit.windowMs,
  limit: (req) => (relaxed(req) ? 100 : env.rateLimit.authMax),
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `acct:${String(req.body?.email ?? '').trim().toLowerCase()}`,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ success: false, error: { message: 'Too many failed sign-in attempts for this account. Please try again later.' } }),
  skip: (req) => env.isTest || !req.body?.email,
});

/**
 * Requests that can trigger an email, successful ones included, so the endpoints cannot
 * be used to flood an inbox or use up the provider's daily quota. Unknown addresses count
 * the same as known ones, so the limit does not reveal which accounts exist.
 */
const emailLimiter = (prefix, factor, key) => rateLimit({
  windowMs: env.rateLimit.windowMs,
  limit: (req) => (relaxed(req) ? 100 : env.rateLimit.emailMax * factor),
  ...(key ? { keyGenerator: (req) => `${prefix}:${key(req)}` } : {}),
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ success: false, error: { message: 'Too many requests. Please wait 15 minutes and try again.' } }),
  skip: () => env.isTest,
});

export const emailIpLimiter = emailLimiter('ip', 4);
export const resetAccountLimiter = emailLimiter('reset', 1, (req) => String(req.body?.email ?? '').trim().toLowerCase());
