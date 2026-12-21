/**
 * In-app notifications. A dedupe_key makes creation idempotent: the unique
 * (user_id, dedupe_key) index means a second insert with the same key is
 * silently ignored, even if two requests race.
 */
import { query } from '../config/db.js';

export async function notify(userId, { type, severity = 'info', title, message, link = null, referenceType = null, referenceId = null, dedupeKey = null }, conn) {
  const sql = `INSERT IGNORE INTO notifications
      (user_id, type, severity, title, message, link, reference_type, reference_id, dedupe_key)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`;
  const params = [userId, type, severity, title.slice(0, 140), message.slice(0, 500), link, referenceType, referenceId, dedupeKey];
  if (conn) {
    const [result] = await conn.execute(sql, params);
    return result.affectedRows > 0;
  }
  const result = await query(sql, params);
  return result.affectedRows > 0;
}
