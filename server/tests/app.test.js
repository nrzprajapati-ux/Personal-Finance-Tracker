import { test, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.BREVO_API_KEY = ''; // never send real email from tests
const { default: app } = await import('../app.js');
const { pool } = await import('../config/db.js');

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}`;
after(async () => { server.close(); await pool.end(); });

test('GET /api/health reports API status and security headers', async () => {
  const res = await fetch(`${base}/api/health`);
  const body = await res.json();
  assert.ok([200, 503].includes(res.status));
  assert.equal(body.data.service, 'personal-finance-tracker-api');
  assert.ok(['connected', 'unreachable'].includes(body.data.database.status));
  assert.equal(res.headers.get('x-powered-by'), null);
  assert.ok(res.headers.get('x-content-type-options'));
});

test('unknown routes return a JSON 404', async () => {
  const res = await fetch(`${base}/api/does-not-exist`);
  assert.equal(res.status, 404);
  const body = await res.json();
  assert.equal(body.success, false);
});

test('malformed JSON returns 400', async () => {
  const res = await fetch(`${base}/api/health`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
});
