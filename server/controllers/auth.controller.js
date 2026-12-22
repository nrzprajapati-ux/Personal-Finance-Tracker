import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { AUTH_COOKIE, cookieOptions, signToken } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import { runScheduledJobs } from '../services/scheduler.service.js';
import { isLocalRequest } from '../utils/requestOrigin.js';

/**
 * Passwords published in the repository for the seeded demo accounts (README,
 * seed.sql, Postman collection). They only work for requests made on this machine;
 * from anywhere else the account must first get a new password.
 */
const PUBLIC_SEED_PASSWORDS = new Set(['Demo@12345', 'Admin@12345']);

// A real bcrypt hash compared against when the email is unknown, so login
// takes the same time whether or not the account exists.
const DUMMY_HASH = bcrypt.hashSync('timing-equaliser', 10);

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

function publicUser(u) {
  return {
    id: u.id, name: u.name, email: u.email, role: u.role, currency: u.currency,
    theme: u.theme, monthly_income_target: u.monthly_income_target ?? null, created_at: u.created_at,
  };
}

function startSession(res, user) {
  res.cookie(AUTH_COOKIE, signToken(user), cookieOptions());
}

export async function register(req, res) {
  const { name, email, password } = req.valid;
  const [existing] = await query('SELECT id FROM users WHERE email = ?', [email]);
  if (existing) throw ApiError.conflict('An account with this email already exists');

  const hash = await bcrypt.hash(password, env.bcryptRounds);
  const result = await query(
    "INSERT INTO users (name, email, password_hash, role, status) VALUES (?, ?, ?, 'user', 'active')",
    [name, email, hash]);
  const [user] = await query('SELECT * FROM users WHERE id = ?', [result.insertId]);

  await audit(req, 'auth.register', { userId: user.id, entityType: 'user', entityId: user.id });
  startSession(res, user);
  res.status(201).json({ success: true, data: { user: publicUser(user) } });
}

export async function login(req, res) {
  const { email, password } = req.valid;
  const [user] = await query('SELECT * FROM users WHERE email = ?', [email]);
  const ok = await bcrypt.compare(password, user?.password_hash ?? DUMMY_HASH);

  if (!user || !ok) {
    await audit(req, 'auth.login_failed', { userId: user?.id ?? null, metadata: { email } });
    throw ApiError.unauthorized('Incorrect email or password');
  }
  if (user.status !== 'active') {
    await audit(req, 'auth.login_blocked', { userId: user.id });
    throw ApiError.forbidden('This account has been disabled. Contact the administrator.');
  }
  if (PUBLIC_SEED_PASSWORDS.has(password) && !isLocalRequest(req)) {
    await audit(req, 'auth.login_blocked_default_password', { userId: user.id });
    throw ApiError.forbidden('This account still uses a publicly known demo password, so it can only sign in on the host machine. Change its password locally first.');
  }

  await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
  await audit(req, 'auth.login', { userId: user.id });
  startSession(res, user);

  // Post any due recurring entries and reminders for this user in the background.
  if (user.role === 'user') runScheduledJobs({ userId: user.id }).catch((e) => console.error('login jobs:', e.message));

  res.json({ success: true, data: { user: publicUser(user) } });
}

export async function logout(req, res) {
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, data: { message: 'Signed out' } });
}

export async function me(req, res) {
  res.json({ success: true, data: { user: publicUser(req.user) } });
}

export async function forgotPassword(req, res) {
  const { email } = req.valid;
  const [user] = await query("SELECT id, status FROM users WHERE email = ?", [email]);
  const response = { success: true, data: { message: 'If an account exists for that email, a reset link has been sent.' } };

  if (user && user.status === 'active') {
    const token = crypto.randomBytes(32).toString('hex');
    await query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [user.id]);
    await query(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [user.id, sha256(token), env.passwordResetTtlMinutes]);
    await audit(req, 'auth.password_reset_requested', { userId: user.id });

    const origin = env.clientUrl.split(',')[0].trim();
    const link = `${origin}/reset-password?token=${token}`;
    // No mail service is configured: in development the link is logged for the developer
    // (and returned below) so the flow can be tested end to end. Production logs must never
    // hold a usable reset token or the address it belongs to: anyone who can read the logs
    // could take over the account. Production records only that a reset was requested.
    if (env.isProduction) console.log(`[password reset] requested for user #${user.id} (no mail service configured)`);
    else if (!env.isTest) console.log(`[password reset] ${email}: ${link}`);
    // Never for requests from outside this machine: that would hand anyone a reset link.
    if (!env.isProduction && isLocalRequest(req)) response.data.devResetUrl = link;
  }
  res.json(response);
}

export async function resetPassword(req, res) {
  const { token, password } = req.valid;
  const userId = await withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT id, user_id FROM password_resets
        WHERE token_hash = ? AND used_at IS NULL AND expires_at > NOW() FOR UPDATE`, [sha256(token)]);
    if (!rows.length) throw ApiError.badRequest('This reset link is invalid or has expired. Please request a new one.');
    const hash = await bcrypt.hash(password, env.bcryptRounds);
    await conn.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, rows[0].user_id]);
    // Single use: invalidate this and every other outstanding token for the user.
    await conn.execute('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [rows[0].user_id]);
    return rows[0].user_id;
  });
  await audit(req, 'auth.password_reset', { userId });
  res.json({ success: true, data: { message: 'Password updated. You can now sign in.' } });
}
