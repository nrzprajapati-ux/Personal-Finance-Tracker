/**
 * Welcome and password-reset emails, with the app in production mode and Brevo stubbed:
 * no real email is sent. Uses throwaway users in the database in .env, deleted at the end;
 * skipped when the database is not reachable.
 */
import { test, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'production';
process.env.BCRYPT_ROUNDS = '4';
process.env.JWT_SECRET = 'x'.repeat(16) + Math.random().toString(36).repeat(4);
process.env.BREVO_API_KEY = 'fake-key-for-tests';
process.env.TRUST_PROXY = '1';
process.env.EMAIL_RATE_LIMIT_MAX = '5';
process.env.MAIL_FROM = 'Sender@example.test';
process.env.CLIENT_URL = 'http://localhost:5173, https://app.example.test/';

const realFetch = globalThis.fetch;
const reply = (status, body) => new Response(JSON.stringify(body), { status });
const healthy = {
  senders: () => reply(200, { senders: [{ email: 'sender@example.test', active: true }] }),
  send: () => reply(201, { messageId: '<stub-id@example.test>' }),
};
let brevo;
let sent;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith('https://api.brevo.com/')) return realFetch(url, init);
  assert.equal(init.headers['api-key'], 'fake-key-for-tests');
  if (String(url).endsWith('/v3/senders')) return brevo.senders();
  sent.push(JSON.parse(init.body));
  return brevo.send();
};

const { default: app } = await import('../app.js');
const { pool, pingDatabase, query } = await import('../config/db.js');

let dbUp = true;
try { await pingDatabase(); await query('SELECT 1 FROM users LIMIT 1'); } catch { dbUp = false; }
const skip = dbUp ? false : 'database not reachable';

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
const PASSWORD = 'Test@12345';
const run = Date.now();
const users = [];

// Everything the app logs, so the tests can assert that nothing sensitive is in it.
let logged = [];
for (const level of ['log', 'warn', 'error']) console[level] = (...args) => { logged.push(args.map(String).join(' ')); };

async function post(path, body, ip = '192.0.2.1') {
  const res = await realFetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip }, body: JSON.stringify(body) });
  return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
async function register(name) {
  const email = `mail_${name}_${run}@example.test`;
  const r = await post('/auth/register', { name: 'Mail Tester', email, password: PASSWORD });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  users.push(email);
  return { email, ...r };
}
async function until(check) {
  for (let i = 0; i < 100 && !check(); i++) await new Promise((r) => setTimeout(r, 20));
  assert.ok(check(), `timed out; log:\n${logged.join('\n')}`);
}
const tokenIn = (mail) => mail.textContent.match(/https:\/\/app\.example\.test\/reset-password\?token=([0-9a-f]{64})/)?.[1];

beforeEach(() => { brevo = { ...healthy }; sent = []; logged = []; });
after(async () => {
  for (const email of users) await query('DELETE FROM users WHERE email = ?', [email]);
  server.close();
  await pool.end();
});

// First, because a successful check is remembered for a minute.
test('provider problems give the same 503 whether or not the account exists', { skip }, async () => {
  const { email } = await register('outage');
  sent = [];
  const problems = {
    'bad key or blocked IP': () => reply(401, { code: 'unauthorized', message: 'unrecognised IP address 1.2.3.4' }),
    'sender not verified': () => reply(200, { senders: [{ email: 'sender@example.test', active: false }] }),
    'other 403': () => reply(403, { code: 'account_suspended', message: 'x' }),
    unreachable: () => { throw new TypeError('fetch failed'); },
  };
  for (const [name, senders] of Object.entries(problems)) {
    brevo.senders = senders;
    const known = await post('/auth/forgot-password', { email }, '192.0.2.50');
    const unknown = await post('/auth/forgot-password', { email: `nobody_${run}@example.test` }, '192.0.2.50');
    assert.equal(known.status, 503, name);
    assert.match(known.body.error.message, /no email was sent/);
    assert.deepEqual(unknown, known, name);
  }
  assert.equal(sent.length, 0);
});

// The first check to succeed in this file, so this answer is the one that gets remembered.
test('a send-only key, which may not read the sender list, can still send reset emails', { skip }, async () => {
  const { email } = await register('sendonly');
  sent = [];
  let checks = 0;
  brevo.senders = () => { checks += 1; return reply(403, { code: 'permission_denied', message: 'api key is not authorized for resource "account"' }); };
  assert.equal((await post('/auth/forgot-password', { email })).status, 200);
  await until(() => sent.length === 1);
  assert.equal(checks, 1);
  assert.ok(tokenIn(sent[0]));
});

test('registration emails the registered address and reports provider acceptance', { skip }, async () => {
  const r = await register('welcome');
  assert.equal(r.body.data.welcomeEmail, 'sent');
  assert.deepEqual(sent[0].to, [{ email: r.email }]);
  assert.match(sent[0].htmlContent, /https:\/\/app\.example\.test\/login/);
  assert.ok(!JSON.stringify(sent[0]).includes('Mail Tester'), 'user-chosen text must not be emailed to an unverified address');
});

test('registration still succeeds, and does not claim success, when the email fails', { skip }, async () => {
  brevo.send = () => reply(402, { code: 'not_enough_credits', message: 'x' });
  const r = await register('failed');
  assert.equal(r.body.data.welcomeEmail, 'failed');
  assert.equal((await post('/auth/login', { email: r.email, password: PASSWORD })).status, 200);
  assert.match(logged.join('\n'), /welcome failed .*HTTP 402 not_enough_credits/);

  brevo.send = () => reply(201, {}); // no message id: not a confirmation
  assert.equal((await register('noid')).body.data.welcomeEmail, 'failed');
});

test('reset email carries a working, single-use, expiring link that is never logged or returned', { skip }, async () => {
  const { email } = await register('reset');
  sent = []; logged = [];

  const known = await post('/auth/forgot-password', { email });
  await until(() => logged.some((l) => /email accepted for user #\d+/.test(l)));
  const unknown = await post('/auth/forgot-password', { email: `nobody_${run}@example.test` });
  assert.equal(known.status, 200);
  assert.deepEqual(unknown.body, known.body);
  assert.equal(known.body.data.devResetUrl, undefined);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].to, [{ email }]);

  const token = tokenIn(sent[0]);
  assert.ok(token && sent[0].htmlContent.includes(token));
  const output = logged.join('\n');
  assert.ok(!output.includes(email), 'email address must not be logged');
  assert.ok(!output.includes(token), 'reset token must not be logged');

  const NEXT = 'Changed@123';
  assert.equal((await post('/auth/reset-password', { token, password: NEXT })).status, 200);
  assert.equal((await post('/auth/reset-password', { token, password: NEXT })).status, 400, 'single use');
  assert.equal((await post('/auth/login', { email, password: NEXT })).status, 200);
  assert.equal((await post('/auth/login', { email, password: PASSWORD })).status, 401);

  await post('/auth/forgot-password', { email });
  await until(() => sent.length === 2);
  await query('UPDATE password_resets SET expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE used_at IS NULL AND user_id = (SELECT id FROM users WHERE email = ?)', [email]);
  assert.equal((await post('/auth/reset-password', { token: tokenIn(sent[1]), password: PASSWORD })).status, 400, 'expired');
});

test('a reset email rejected after the check is logged without the address', { skip }, async () => {
  const { email } = await register('late');
  brevo.send = () => reply(400, { code: 'invalid_parameter', message: `bad address ${email}` });
  assert.equal((await post('/auth/forgot-password', { email })).status, 200);
  await until(() => logged.some((l) => /email failed for user #\d+ .*HTTP 400 invalid_parameter/.test(l)));
  assert.ok(!logged.join('\n').includes(email));
});

test('reset requests are limited per address, successful ones included', { skip }, async () => {
  const email = `flood_${run}@example.test`;
  const codes = [];
  for (let i = 0; i < 6; i++) codes.push((await post('/auth/forgot-password', { email }, `192.0.2.${10 + i}`)).status);
  assert.deepEqual(codes, [200, 200, 200, 200, 200, 429]);
});
