/**
 * Admin panel. Deliberately never reads users' financial tables
 * (transactions, accounts, budgets, ...) — only account metadata, system
 * health and the security audit log.
 */
import { query, pingDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams } from '../validators/common.js';
import { audit } from '../services/audit.service.js';

export async function stats(req, res) {
  const [[users], signups, [logins], db] = await Promise.all([
    query(`SELECT COUNT(*) AS total,
                  SUM(status = 'active') AS active, SUM(status = 'disabled') AS disabled,
                  SUM(role = 'admin') AS admins,
                  SUM(created_at >= DATE_SUB(NOW(), INTERVAL 30 DAY)) AS new_30d,
                  SUM(last_login_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)) AS active_7d
             FROM users`),
    query(`SELECT DATE_FORMAT(created_at, '%Y-%m-01') AS month, COUNT(*) AS count FROM users
            WHERE created_at >= DATE_SUB(DATE_FORMAT(NOW(), '%Y-%m-01'), INTERVAL 11 MONTH)
            GROUP BY month ORDER BY month`),
    query(`SELECT SUM(action = 'auth.login') AS logins, SUM(action = 'auth.login_failed') AS failed
             FROM audit_log WHERE created_at >= DATE_SUB(NOW(), INTERVAL 7 DAY)`),
    pingDatabase().then((d) => ({ status: 'connected', ...d })).catch((e) => ({ status: 'unreachable', error: e.code })),
  ]);
  const mem = process.memoryUsage();
  res.json({
    success: true,
    data: {
      users: Object.fromEntries(Object.entries(users).map(([k, v]) => [k, Number(v ?? 0)])),
      signups_by_month: signups,
      security: { logins_7d: Number(logins.logins ?? 0), failed_logins_7d: Number(logins.failed ?? 0) },
      system: {
        environment: env.nodeEnv, node: process.version, uptime_seconds: Math.round(process.uptime()),
        memory_mb: Math.round(mem.rss / 1048576), database: db,
      },
    },
  });
}

export async function listUsers(req, res) {
  const { page, limit, offset } = pageParams(req, 20);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.q) {
    const like = `%${req.query.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push('(name LIKE ? OR email LIKE ?)'); params.push(like, like);
  }
  if (req.query.status === 'active' || req.query.status === 'disabled') { where.push('status = ?'); params.push(req.query.status); }
  if (req.query.role === 'user' || req.query.role === 'admin') { where.push('role = ?'); params.push(req.query.role); }
  const [rows, [{ total }]] = await Promise.all([
    query(`SELECT id, name, email, role, status, last_login_at, created_at FROM users WHERE ${where.join(' AND ')}
            ORDER BY created_at DESC, id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params),
    query(`SELECT COUNT(*) AS total FROM users WHERE ${where.join(' AND ')}`, params),
  ]);
  res.json({ success: true, data: rows, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
}

export async function setStatus(req, res) {
  const id = req.params.id;
  const { status } = req.valid;
  if (id === req.user.id) throw ApiError.badRequest('You cannot change the status of your own account');
  const [target] = await query('SELECT id, role, status FROM users WHERE id = ?', [id]);
  if (!target) throw ApiError.notFound('User not found');
  if (target.role === 'admin' && status === 'disabled') throw ApiError.badRequest('Administrators cannot be disabled. Change their role first.');
  await query('UPDATE users SET status = ? WHERE id = ?', [status, id]);
  await audit(req, status === 'disabled' ? 'admin.user.disable' : 'admin.user.enable', { entityType: 'user', entityId: id });
  res.json({ success: true, data: { id, status } });
}

export async function setRole(req, res) {
  const id = req.params.id;
  const { role } = req.valid;
  if (id === req.user.id) throw ApiError.badRequest('You cannot change your own role');
  const [target] = await query('SELECT id FROM users WHERE id = ?', [id]);
  if (!target) throw ApiError.notFound('User not found');
  await query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  await audit(req, 'admin.user.role', { entityType: 'user', entityId: id, metadata: { role } });
  res.json({ success: true, data: { id, role } });
}

export async function auditLog(req, res) {
  const { page, limit, offset } = pageParams(req, 25);
  const where = ['1 = 1'];
  const params = [];
  if (req.query.action) { where.push('l.action LIKE ?'); params.push(`${req.query.action.replace(/[\\%_]/g, (m) => `\\${m}`)}%`); }
  const [rows, [{ total }]] = await Promise.all([
    query(`SELECT l.id, l.action, l.entity_type, l.entity_id, l.ip_address, l.created_at, u.name AS user_name, u.email AS user_email
             FROM audit_log l LEFT JOIN users u ON u.id = l.user_id WHERE ${where.join(' AND ')}
            ORDER BY l.created_at DESC, l.id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params),
    query(`SELECT COUNT(*) AS total FROM audit_log l WHERE ${where.join(' AND ')}`, params),
  ]);
  res.json({ success: true, data: rows, meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) } });
}
