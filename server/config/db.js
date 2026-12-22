/**
 * MySQL connection pool (mysql2/promise).
 *  - decimalNumbers: false  -> DECIMAL columns arrive as strings, so money
 *    never passes through a JS float. Use utils/money.js for arithmetic.
 *  - dateStrings for DATE columns avoids timezone shifts on calendar dates.
 *  - Always use pool.execute(sql, params) with placeholders (no string SQL).
 */
import mysql from 'mysql2/promise';
import { env } from './env.js';

export const pool = mysql.createPool({
  host: env.db.host,
  port: env.db.port,
  user: env.db.user,
  password: env.db.password,
  database: env.db.database,
  connectionLimit: env.db.connectionLimit,
  waitForConnections: true,
  ssl: env.db.ssl, // undefined for the local MySQL; verified TLS for TiDB Cloud (see env.js)
  // Managed/serverless databases and cloud load balancers drop idle TCP connections.
  // Keep-alive plus closing idle pool connections after a minute avoids handing out
  // a dead socket (ECONNRESET / PROTOCOL_CONNECTION_LOST) after a quiet period.
  enableKeepAlive: true,
  keepAliveInitialDelay: 10_000,
  maxIdle: env.db.connectionLimit,
  idleTimeout: 60_000,
  connectTimeout: 15_000,
  decimalNumbers: false,
  dateStrings: ['DATE'],
  timezone: 'Z',
  charset: 'utf8mb4',
  namedPlaceholders: false,
  multipleStatements: false,
});

// mysql2 reads DATETIME/TIMESTAMP values as UTC (timezone: 'Z'), so MySQL must also
// write them in UTC. Without this, NOW()/CURRENT_TIMESTAMP follow the server's system
// zone (e.g. IST) and every timestamp shows up hours off in the app.
pool.on('connection', (conn) => { conn.query("SET time_zone = '+00:00'"); });

/** Run a parameterized query and return rows. */
export async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

/** Run work inside a DB transaction; rolls back on any thrown error. */
export async function withTransaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

/** Lightweight connectivity check used by /api/health. */
export async function pingDatabase() {
  const started = Date.now();
  const [rows] = await pool.query('SELECT VERSION() AS version, DATABASE() AS db');
  return { ...rows[0], latencyMs: Date.now() - started };
}

/** TLS protocol of a pooled connection, or null when the connection is unencrypted. */
export async function connectionTls() {
  const [rows] = await pool.query("SHOW SESSION STATUS LIKE 'Ssl_version'");
  return rows[0]?.Value || null;
}
