/**
 * Authentication and authorization.
 *
 * The JWT lives in an httpOnly, SameSite=Strict cookie (not readable by page
 * scripts). A Bearer header is also accepted for API clients such as Postman.
 * The user's status is re-checked in the database on every request, so a
 * disabled account loses access immediately even with an unexpired token.
 */
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';

export const AUTH_COOKIE = 'pft_token';

/**
 * Short fingerprint of the current password hash. Stored in the token and
 * re-checked on every request, so changing or resetting a password revokes every
 * session issued before it, with no extra table or column.
 */
export function passwordVersion(passwordHash) {
  return crypto.createHmac('sha256', env.jwt.secret).update(String(passwordHash)).digest('base64url').slice(0, 16);
}

export function signToken(user) {
  return jwt.sign({ sub: String(user.id), role: user.role, pwv: passwordVersion(user.password_hash) }, env.jwt.secret, {
    algorithm: 'HS256',
    expiresIn: env.jwt.expiresIn,
  });
}

export function cookieOptions() {
  return {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'strict',
    path: '/api',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

function readToken(req) {
  const header = req.get('authorization');
  if (header?.startsWith('Bearer ')) return header.slice(7).trim();
  return req.cookies?.[AUTH_COOKIE];
}

export async function requireAuth(req, _res, next) {
  const token = readToken(req);
  if (!token) throw ApiError.unauthorized();

  let payload;
  try {
    payload = jwt.verify(token, env.jwt.secret, { algorithms: ['HS256'] });
  } catch {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }

  const [user] = await query(
    `SELECT id, name, email, role, status, currency, theme, monthly_income_target, created_at, password_hash
       FROM users WHERE id = ?`, [Number(payload.sub)]);
  if (!user) throw ApiError.unauthorized('Account not found');
  if (payload.pwv !== passwordVersion(user.password_hash)) {
    throw ApiError.unauthorized('Your session has expired. Please sign in again.');
  }
  delete user.password_hash;
  if (user.status !== 'active') throw ApiError.forbidden('This account has been disabled. Contact the administrator.');

  req.user = user;
  next();
}

export function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) throw ApiError.forbidden();
    next();
  };
}

/**
 * Cookie-based auth needs CSRF protection. SameSite=Strict already blocks
 * cross-site cookies; as defence in depth, state-changing requests that
 * carry an Origin header must come from an allowed origin.
 */
export function originCheck(req, _res, next) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // same-origin form posts / non-browser clients
  const allowed = env.clientUrl.split(',').map((o) => o.trim());
  const self = `${req.protocol}://${req.get('host')}`;
  if (origin === self || allowed.includes(origin)) return next();
  next(ApiError.forbidden('Cross-origin request blocked'));
}
