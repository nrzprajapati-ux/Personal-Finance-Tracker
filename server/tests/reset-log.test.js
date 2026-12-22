/**
 * In production, a password-reset request must never write the reset token or the
 * email address to the logs, and must never return a reset link to the client.
 * Runs the app in production mode against the database in .env with a throwaway
 * user that is deleted at the end. Skipped when the database is not reachable.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'production';
process.env.BCRYPT_ROUNDS = '4';
process.env.JWT_SECRET ||= 'x'.repeat(16) + Math.random().toString(36).repeat(4);
const { default: app } = await import('../app.js');
const { pool, pingDatabase, query } = await import('../config/db.js');

let dbUp = true;
try { await pingDatabase(); await query('SELECT 1 FROM users LIMIT 1'); } catch { dbUp = false; }

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
const email = `resetlog_${Date.now()}@example.test`;
const PASSWORD = 'Test@12345';
let cookie = '';

after(async () => {
  if (cookie) {
    await fetch(`${base}/profile`, { method: 'DELETE', headers: { cookie, 'Content-Type': 'application/json' }, body: JSON.stringify({ password: PASSWORD }) }).catch(() => {});
  }
  server.close();
  await pool.end();
});

test('production password reset logs neither the token nor the email', { skip: dbUp ? false : 'database not reachable' }, async () => {
  const reg = await fetch(`${base}/auth/register`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Reset Log Tester', email, password: PASSWORD }),
  });
  assert.equal(reg.status, 201);
  cookie = reg.headers.get('set-cookie').split(';')[0];

  const logged = [];
  const original = console.log;
  console.log = (...args) => { logged.push(args.join(' ')); };
  let body;
  try {
    const res = await fetch(`${base}/auth/forgot-password`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }),
    });
    assert.equal(res.status, 200);
    body = await res.json();
  } finally {
    console.log = original;
  }

  const output = logged.join('\n');
  assert.match(output, /\[password reset\] requested for user #\d+/);
  assert.ok(!output.includes(email), 'email address must not be logged');
  assert.ok(!/token=|[0-9a-f]{64}/.test(output), 'reset token must not be logged');
  assert.equal(body.data.devResetUrl, undefined, 'no reset link in a production response');
});
