#!/usr/bin/env node
/** Verifies the .env DB settings and lists tables with row counts. */
import { pool, pingDatabase } from '../config/db.js';

try {
  const info = await pingDatabase();
  console.log(`Connected to ${info.db} on ${info.version} (${info.latencyMs} ms)`);
  const [rows] = await pool.query(
    `SELECT table_name AS name FROM information_schema.tables
     WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name`);
  for (const { name } of rows) {
    const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM \`${name}\``);
    console.log(`  ${name.padEnd(20)} ${n}`);
  }
} catch (err) {
  console.error('Connection failed:', err.code || err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
