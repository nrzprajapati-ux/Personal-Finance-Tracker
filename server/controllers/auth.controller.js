import crypto from 'node:crypto';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { AUTH_COOKIE, cookieOptions, signToken } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';
import { runScheduledJobs } from '../services/scheduler.service.js';
import {
  appUrl, checkEmailService, isEmailConfigured, sendPasswordResetEmail, sendWelcomeEmail,
} from '../services/email.service.js';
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

/** 'sent' only when the provider accepted the message. */
async function deliverWelcome(user) {
  if (!isEmailConfigured()) return 'not_configured';
  try {
    const messageId = await sendWelcomeEmail(user.email);
    console.log(`[email] welcome accepted for user #${user.id} (${messageId})`);
    return 'sent';
  } catch (err) {
    console.error(`[email] welcome failed for user #${user.id} (${err.message})`);
    return 'failed';
  }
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
  // The account exists whatever happens to the email, so a failure is reported, not thrown.
  res.status(201).json({ success: true, data: { user: publicUser(user), welcomeEmail: await deliverWelcome(user) } });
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
  // Development aid: with no email service, the link is shown to a developer on this machine only.
  const showLink = !env.isProduction && !isEmailConfigured() && isLocalRequest(req);

  // Checked before looking the account up, so an outage gives everyone the same answer
  // and does not reveal which addresses have an account.
  if (!showLink) {
    try {
      await checkEmailService();
    } catch (err) {
      console.error(`[password reset] email service unavailable (${err.message})`);
      throw new ApiError(503, 'We cannot send password reset emails right now, so no email was sent. Please try again later.');
    }
  }

  const [user] = await query("SELECT id, status FROM users WHERE email = ?", [email]);
  const response = {
    success: true,
    data: {
      message: 'If an account exists for that email, a reset link is on its way. If it does not arrive within a few minutes, check your spam folder or try again.',
      expiresInMinutes: env.passwordResetTtlMinutes,
    },
  };

  if (user && user.status === 'active') {
    const token = crypto.randomBytes(32).toString('hex');
    await query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [user.id]);
    await query(
      'INSERT INTO password_resets (user_id, token_hash, expires_at) VALUES (?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE))',
      [user.id, sha256(token), env.passwordResetTtlMinutes]);
    await audit(req, 'auth.password_reset_requested', { userId: user.id });

    const link = `${appUrl()}/reset-password?token=${token}`;
    if (showLink) {
      if (!env.isTest) console.log(`[password reset] ${email}: ${link}`);
      response.data.devResetUrl = link;
    } else {
      // Not awaited: the extra time, or a failure for this one address, would reveal that
      // the account exists. The outcome goes to the log, without the address or the token.
      sendPasswordResetEmail(email, link)
        .then((messageId) => console.log(`[password reset] email accepted for user #${user.id} (${messageId})`))
        .catch((err) => console.error(`[password reset] email failed for user #${user.id} (${err.message})`));
    }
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
