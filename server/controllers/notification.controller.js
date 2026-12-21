import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams } from '../validators/common.js';

export async function listNotifications(req, res) {
  const { page, limit, offset } = pageParams(req, 20);
  const where = ['user_id = ?'];
  const params = [req.user.id];
  if (req.query.unread === 'true') where.push('is_read = 0');
  if (req.query.type) { where.push('type = ?'); params.push(req.query.type); }
  const [rows, [{ total }], [{ unread }]] = await Promise.all([
    query(`SELECT id, type, severity, title, message, link, is_read, read_at, created_at FROM notifications
            WHERE ${where.join(' AND ')} ORDER BY created_at DESC, id DESC LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params),
    query(`SELECT COUNT(*) AS total FROM notifications WHERE ${where.join(' AND ')}`, params),
    query('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]),
  ]);
  res.json({
    success: true,
    data: rows.map((n) => ({ ...n, is_read: !!n.is_read })),
    meta: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)), unread },
  });
}

export async function unreadCount(req, res) {
  const [{ unread }] = await query('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ success: true, data: { unread } });
}

export async function markRead(req, res) {
  const result = await query(
    'UPDATE notifications SET is_read = 1, read_at = COALESCE(read_at, NOW()) WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!result.affectedRows) throw ApiError.notFound('Notification not found');
  res.json({ success: true, data: { id: req.params.id } });
}

export async function markAllRead(req, res) {
  const result = await query('UPDATE notifications SET is_read = 1, read_at = NOW() WHERE user_id = ? AND is_read = 0', [req.user.id]);
  res.json({ success: true, data: { updated: result.affectedRows } });
}

export async function deleteNotification(req, res) {
  const result = await query('DELETE FROM notifications WHERE id = ? AND user_id = ?', [req.params.id, req.user.id]);
  if (!result.affectedRows) throw ApiError.notFound('Notification not found');
  res.json({ success: true, data: { id: req.params.id } });
}
