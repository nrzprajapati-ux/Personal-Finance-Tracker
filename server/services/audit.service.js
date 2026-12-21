/** Security audit trail. Records who did what — never financial details. */
import { query } from '../config/db.js';

export async function audit(req, action, { userId, entityType = null, entityId = null, metadata = null } = {}) {
  try {
    await query(
      `INSERT INTO audit_log (user_id, action, entity_type, entity_id, ip_address, user_agent, metadata)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        userId ?? req?.user?.id ?? null,
        action,
        entityType,
        entityId,
        req?.ip?.slice(0, 45) ?? null,
        req?.get?.('user-agent')?.slice(0, 255) ?? null,
        metadata ? JSON.stringify(metadata) : null,
      ]);
  } catch (err) {
    // Auditing must never break the request it is recording.
    console.error('audit_log write failed:', err.code || err.message);
  }
}
