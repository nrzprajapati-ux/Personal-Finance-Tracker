import { pingDatabase } from '../config/db.js';
import { env } from '../config/env.js';

export async function getHealth(_req, res) {
  const payload = {
    status: 'ok',
    service: 'personal-finance-tracker-api',
    environment: env.nodeEnv,
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
    database: { status: 'unknown' },
  };

  try {
    const db = await pingDatabase();
    payload.database = { status: 'connected', name: db.db, version: db.version, latencyMs: db.latencyMs };
  } catch (err) {
    payload.status = 'degraded';
    payload.database = { status: 'unreachable', error: env.isProduction ? undefined : err.code || err.message };
  }

  res.status(payload.status === 'ok' ? 200 : 503).json({ success: payload.status === 'ok', data: payload });
}
