/** Production without email settings must say so instead of claiming that a link was sent. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'x'.repeat(16) + Math.random().toString(36).repeat(4);
process.env.BREVO_API_KEY = '';
process.env.MAIL_FROM = '';
console.error = () => {};
const { default: app } = await import('../app.js');
const { pool } = await import('../config/db.js');

const server = app.listen(0);
after(async () => { server.close(); await pool.end(); });

test('forgot-password returns 503 and no reset link', async () => {
  const res = await fetch(`http://127.0.0.1:${server.address().port}/api/auth/forgot-password`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'someone@example.test' }),
  });
  assert.equal(res.status, 503);
  const text = await res.text();
  assert.match(text, /no email was sent/);
  assert.ok(!/token=/.test(text));
});
