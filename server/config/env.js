/**
 * Loads and validates environment variables once, at startup.
 * The process refuses to start with missing or weak secrets in production.
 */
import dotenv from 'dotenv';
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

function int(name, fallback) {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const n = Number.parseInt(raw, 10);
  if (Number.isNaN(n)) throw new Error(`Environment variable ${name} must be an integer`);
  return n;
}

const jwtSecret = required('JWT_SECRET', isProduction ? undefined : 'dev-only-insecure-secret-change-me-0123456789');
if (isProduction && jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be at least 32 characters in production');
}

export const env = Object.freeze({
  nodeEnv,
  isProduction,
  isTest: nodeEnv === 'test',
  port: int('PORT', 5000),
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: Object.freeze({
    host: process.env.DB_HOST || '127.0.0.1',
    port: int('DB_PORT', 3306),
    user: required('DB_USER', isProduction ? undefined : 'root'),
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME || 'finance_tracker',
    connectionLimit: int('DB_CONNECTION_LIMIT', 10),
  }),
  jwt: Object.freeze({
    secret: jwtSecret,
    expiresIn: process.env.JWT_EXPIRES_IN || '1d',
  }),
  bcryptRounds: int('BCRYPT_ROUNDS', 12),
  passwordResetTtlMinutes: int('PASSWORD_RESET_TTL_MINUTES', 30),
  rateLimit: Object.freeze({
    windowMs: int('RATE_LIMIT_WINDOW_MS', 15 * 60 * 1000),
    max: int('RATE_LIMIT_MAX', 300),
    authMax: int('AUTH_RATE_LIMIT_MAX', 10),
  }),
});
