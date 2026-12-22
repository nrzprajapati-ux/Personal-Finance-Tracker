#!/usr/bin/env node
/**
 * Creates the database from ../database/schema.sql and loads ../database/seed.sql.
 *
 *   npm run db:setup              # refuses if the database already has tables
 *   npm run db:setup -- --force   # DROPS and recreates the database
 *   npm run db:setup -- --no-seed # schema only
 *   --remote                      # required when DB_HOST is not a local server
 *
 * multipleStatements is enabled ONLY for this admin script, never in the API pool.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { env } from '../config/env.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sqlDir = path.resolve(here, '../../database');
const args = new Set(process.argv.slice(2));
const force = args.has('--force');
const seed = !args.has('--no-seed');
const dbName = env.db.database;

if (!/^[A-Za-z0-9_]+$/.test(dbName)) {
  console.error('DB_NAME may only contain letters, numbers and underscores.');
  process.exit(1);
}

const withDbName = (sql) => sql.replace(/\bfinance_tracker\b/g, dbName);

// schema.sql begins with DROP DATABASE. Never run it against a remote (production)
// server by accident: that needs an explicit --remote flag.
const isLocalHost = ['127.0.0.1', 'localhost', '::1'].includes(env.db.host);
if (!isLocalHost && !args.has('--remote')) {
  console.error(`DB_HOST is ${env.db.host}, not a local server. db:setup runs schema.sql, which DROPS`
    + ` the "${dbName}" database before recreating it. Re-run with --remote only if that is intended.`);
  process.exit(1);
}

let conn;
try {
  conn = await mysql.createConnection({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  ssl: env.db.ssl,
  multipleStatements: true,
  charset: 'utf8mb4',
  });
} catch (err) {
  console.error(`Cannot connect to MySQL at ${env.db.host}:${env.db.port} as "${env.db.user}": ${err.code || err.message}`);
  console.error('Check DB_HOST, DB_PORT, DB_USER and DB_PASSWORD in your .env file.');
  process.exit(1);
}

try {
  const [existing] = await conn.query(
    'SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = ?', [dbName]);
  if (existing[0].n > 0 && !force) {
    console.error(`Database "${dbName}" already has ${existing[0].n} tables. Re-run with --force to DROP and recreate it.`);
    process.exitCode = 1;
  } else {
    console.log(`Creating schema in "${dbName}"...`);
    await conn.query(withDbName(await fs.readFile(path.join(sqlDir, 'schema.sql'), 'utf8')));
    if (seed) {
      console.log('Loading seed data...');
      await conn.query(withDbName(await fs.readFile(path.join(sqlDir, 'seed.sql'), 'utf8')));
    }
    const [tables] = await conn.query(
      "SELECT table_name AS t, table_rows AS r FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE' ORDER BY table_name", [dbName]);
    console.log(`Done. ${tables.length} tables:`, tables.map((x) => x.t ?? x.TABLE_NAME).join(', '));
  }
} catch (err) {
  console.error('Database setup failed:', err.code || '', err.message);
  process.exitCode = 1;
} finally {
  await conn.end();
}
