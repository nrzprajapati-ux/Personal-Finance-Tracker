/**
 * Deleting an account removes the user's rows AND their receipt files on disk.
 * Uses a throwaway user against the database in .env; skipped when it is not reachable.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

process.env.NODE_ENV = 'test';
process.env.BREVO_API_KEY = ''; // never send real email from tests
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('../app.js');
const { pool, pingDatabase, query } = await import('../config/db.js');
const { UPLOAD_DIR } = await import('../middleware/upload.js');
const { todayISO } = await import('../utils/dates.js');

let dbUp = true;
try { await pingDatabase(); await query('SELECT 1 FROM users LIMIT 1'); } catch { dbUp = false; }

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
const email = `acctdel_${Date.now()}@example.test`;
const PASSWORD = 'Test@12345';
let cookie = '';
let deleted = false;

async function api(method, p, body) {
  const init = { method, headers: { cookie } };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  const res = await fetch(base + p, init);
  const set = res.headers.get('set-cookie');
  if (set?.startsWith('pft_token=')) cookie = set.split(';')[0];
  return { status: res.status, data: (await res.json().catch(() => null))?.data };
}

after(async () => {
  if (!deleted && cookie) await api('DELETE', '/profile', { password: PASSWORD }).catch(() => {});
  server.close();
  await pool.end();
});

test('account deletion removes rows and receipt files', { skip: dbUp ? false : 'database not reachable' }, async () => {
  assert.equal((await api('POST', '/auth/register', { name: 'Delete Tester', email, password: PASSWORD })).status, 201);
  const userId = (await api('GET', '/auth/me')).data.user.id;
  const cat = await api('POST', '/categories', { name: 'Receipts test', type: 'expense' });
  const acct = await api('POST', '/accounts', { name: 'Wallet', type: 'cash', opening_balance: '100' });
  const txn = await api('POST', '/transactions', {
    type: 'expense', account_id: acct.data.id, category_id: cat.data.id, amount: '12.50', txn_date: todayISO(), description: 'Receipt',
  });
  assert.equal(txn.status, 201);

  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), 'receipt.png');
  const up = await api('POST', `/transactions/${txn.data.id}/attachments`, fd);
  assert.equal(up.status, 201);
  const [{ stored_name: stored }] = await query('SELECT stored_name FROM attachments WHERE id = ?', [up.data.id]);
  assert.ok(fs.existsSync(path.join(UPLOAD_DIR, stored)));

  assert.equal((await api('DELETE', '/profile', { password: 'Wrong@1234' })).status, 400);
  assert.equal((await api('DELETE', '/profile', { password: PASSWORD })).status, 200);
  deleted = true;

  assert.equal(fs.existsSync(path.join(UPLOAD_DIR, stored)), false, 'receipt file must be removed');
  const [left] = await query(
    `SELECT (SELECT COUNT(*) FROM users WHERE id = ?) + (SELECT COUNT(*) FROM transactions WHERE user_id = ?)
          + (SELECT COUNT(*) FROM attachments WHERE user_id = ?) + (SELECT COUNT(*) FROM accounts WHERE user_id = ?) AS n`,
    [userId, userId, userId, userId]);
  assert.equal(Number(left.n), 0);
});
