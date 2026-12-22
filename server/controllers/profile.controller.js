import fs from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { env } from '../config/env.js';
import { query, withTransaction } from '../config/db.js';
import { UPLOAD_DIR } from '../middleware/upload.js';
import { ApiError } from '../utils/ApiError.js';
import { AUTH_COOKIE, cookieOptions, signToken } from '../middleware/auth.js';
import { audit } from '../services/audit.service.js';

export async function getProfile(req, res) {
  const [stats] = await query(
    `SELECT (SELECT COUNT(*) FROM transactions WHERE user_id = ?) AS transactions,
            (SELECT COUNT(*) FROM accounts WHERE user_id = ? AND is_archived = 0) AS accounts,
            (SELECT MIN(txn_date) FROM transactions WHERE user_id = ?) AS first_transaction`,
    [req.user.id, req.user.id, req.user.id]);
  res.json({ success: true, data: { user: req.user, stats } });
}

export async function updateProfile(req, res) {
  const { name, email, currency, theme, monthly_income_target: target } = req.valid;
  if (email && email !== req.user.email) {
    const [taken] = await query('SELECT id FROM users WHERE email = ? AND id <> ?', [email, req.user.id]);
    if (taken) throw ApiError.conflict('That email is already used by another account');
  }
  await query(
    `UPDATE users SET name = COALESCE(?, name), email = COALESCE(?, email), currency = COALESCE(?, currency),
            theme = COALESCE(?, theme), monthly_income_target = ?
      WHERE id = ?`,
    [name ?? null, email ?? null, currency ?? null, theme ?? null,
      target === undefined ? req.user.monthly_income_target : (target || null), req.user.id]);
  const [user] = await query(
    'SELECT id, name, email, role, currency, theme, monthly_income_target, created_at FROM users WHERE id = ?', [req.user.id]);
  await audit(req, 'profile.update');
  res.json({ success: true, data: { user } });
}

export async function changePassword(req, res) {
  const { current_password: current, new_password: next } = req.valid;
  const [row] = await query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(current, row.password_hash))) {
    throw ApiError.badRequest('Current password is incorrect', { current_password: 'Current password is incorrect' });
  }
  if (current === next) throw ApiError.badRequest('Choose a different password', { new_password: 'New password must differ from the current one' });
  const newHash = await bcrypt.hash(next, env.bcryptRounds);
  await query('UPDATE users SET password_hash = ? WHERE id = ?', [newHash, req.user.id]);
  await query('UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL', [req.user.id]);
  await audit(req, 'auth.password_change');
  // Every other session was revoked by the new password; re-issue this one.
  res.cookie(AUTH_COOKIE, signToken({ id: req.user.id, role: req.user.role, password_hash: newHash }), cookieOptions());
  res.json({ success: true, data: { message: 'Password changed' } });
}

export async function deleteAccount(req, res) {
  const { password } = req.valid;
  const [row] = await query('SELECT password_hash, role FROM users WHERE id = ?', [req.user.id]);
  if (!(await bcrypt.compare(password, row.password_hash))) {
    throw ApiError.badRequest('Password is incorrect', { password: 'Password is incorrect' });
  }
  if (row.role === 'admin') {
    const [{ n }] = await query("SELECT COUNT(*) AS n FROM users WHERE role = 'admin' AND status = 'active'");
    if (n <= 1) throw ApiError.badRequest('The last active administrator cannot delete their account');
  }
  await audit(req, 'profile.delete', { entityType: 'user', entityId: req.user.id });
  // Receipt rows cascade away with the user, but their files would stay on disk:
  // note them first and remove them once the rows are gone.
  const files = await query('SELECT stored_name FROM attachments WHERE user_id = ?', [req.user.id]);
  // Transactions RESTRICT account deletion, so remove them first; the rest cascades.
  // One transaction, so a failure cannot leave an account without its transactions.
  await withTransaction(async (conn) => {
    await conn.execute('DELETE FROM transactions WHERE user_id = ?', [req.user.id]);
    await conn.execute('DELETE FROM users WHERE id = ?', [req.user.id]);
  });
  await Promise.all(files.map((f) => fs.unlink(path.join(UPLOAD_DIR, f.stored_name)).catch(() => {})));
  res.clearCookie(AUTH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ success: true, data: { message: 'Account deleted' } });
}
