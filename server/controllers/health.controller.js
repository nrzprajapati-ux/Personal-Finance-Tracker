import { pingDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { isEmailConfigured } from '../services/email.service.js';
import { isLocalRequest } from '../utils/requestOrigin.js';

export async function getHealth(req, res) {
  const local = isLocalRequest(req);
  const payload = {
    status: 'ok',
    service: 'personal-finance-tracker-api',
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database: { status: 'unknown' },
    email: { status: isEmailConfigured() ? 'configured' : 'not_configured' },
  };

  try {
    const db = await pingDatabase();
    payload.database = local
      ? { status: 'connected', name: db.db, version: db.version, latencyMs: db.latencyMs }
      : { status: 'connected' };
  } catch (err) {
    payload.status = 'degraded';
    payload.database = { status: 'unreachable', error: env.isProduction || !local ? undefined : err.code || err.message };
  }

  res.status(payload.status === 'ok' ? 200 : 503).json({ success: payload.status === 'ok', data: payload });
}
