/**
 * Loads and validates environment variables once, at startup.
 * The process refuses to start with missing or weak secrets in production.
 */
import crypto from 'node:crypto';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
// server/.env first, then the project-root .env as a fallback
dotenv.config({ path: path.resolve(here, '../.env'), quiet: true });
dotenv.config({ path: path.resolve(here, '../../.env'), quiet: true });

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

function required(name, fallback) {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function bool(name) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return undefined;
  if (/^(1|true|yes|on)$/i.test(raw)) return true;
  if (/^(0|false|no|off)$/i.test(raw)) return false;
  throw new Error(`Environment variable ${name} must be true or false`);
}

/**
 * TLS for the database connection. Off for the local MySQL; on for managed databases.
 * DB_SSL=true|false decides; when unset it is on for TiDB Cloud hosts, which refuse
 * plain connections. The server certificate is always verified (Node's built-in CA
 * list covers TiDB Cloud Serverless); DB_SSL_CA points to a PEM file for clusters
 * whose certificate needs a specific CA (e.g. TiDB Cloud Dedicated).
 */
function dbSsl(host) {
  const enabled = bool('DB_SSL') ?? /\.tidbcloud\.com$/i.test(host);
  if (!enabled) return undefined;
  const caPath = process.env.DB_SSL_CA;
  return {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
    ...(caPath ? { ca: fs.readFileSync(path.resolve(caPath), 'utf8') } : {}),
  };
}

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Environment variable ${name} must be an integer`);
  return n;
}

// Without JWT_SECRET in development, use a random per-process secret (sessions end on
// restart) rather than a constant published in the repository, which would let anyone
// forge a session token for a dev server that is reachable from outside.
let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (isProduction) throw new Error('Missing required environment variable: JWT_SECRET');
  jwtSecret = crypto.randomBytes(48).toString('hex');
  if (nodeEnv !== 'test') console.warn('JWT_SECRET is not set: using a random secret for this run (sessions reset on restart).');
}
if (isProduction && (jwtSecret.length < 32 || /^(replace-with|dev-only|changeme|secret)/i.test(jwtSecret))) {
  throw new Error('JWT_SECRET must be a random value of at least 32 characters in production');
}

const dbHost = process.env.DB_HOST || '127.0.0.1';

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: int('PORT', 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: Object.freeze({
    host: dbHost,
    port: int('DB_PORT', 3306),
    user: required('DB_USER', isProduction ? undefined : 'root'),
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'finance_tracker',
    connectionLimit: int('DB_CONNECTION_LIMIT', 10),
    ssl: dbSsl(dbHost),
  }),
  jwt: Object.freeze({
    secret: jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  }),
  // Transactional email (Brevo). Without both values the app runs, but sends no email.
  mail: Object.freeze({
    apiKey: (process.env.BREVO_API_KEY ?? '').trim(),
    from: (process.env.MAIL_FROM ?? '').trim(),
    fromName: (process.env.MAIL_FROM_NAME ?? '').trim() || 'Finance Tracker',
  }),
  bcryptRounds: int('BCRYPT_ROUNDS', 12),
  passwordResetTtlMinutes: int('PASSWORD_RESET_TTL_MINUTES', 30),
  rateLimit: Object.freeze({
    windowMs: int('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
    max: int('RATE_LIMIT_MAX', 300),
    authMax: int('AUTH_RATE_LIMIT_MAX', 10),
    emailMax: int('EMAIL_RATE_LIMIT_MAX', 5),
  }),
});
