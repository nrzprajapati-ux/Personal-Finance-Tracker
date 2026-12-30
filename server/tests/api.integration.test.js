/**
 * End-to-end API tests against a real MySQL database (the one in .env).
 * They register a throwaway user, exercise every module, and delete the
 * user at the end, so the seeded demo data is left untouched.
 * Skipped automatically when the database is not reachable.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.BREVO_API_KEY = ''; // never send real email from tests
process.env.BCRYPT_ROUNDS = '4';
const { default: app } = await import('../app.js');
const { pool, pingDatabase, query } = await import('../config/db.js');
const { todayISO, monthStart, addDays } = await import('../utils/dates.js');
const { runScheduledJobs } = await import('../services/scheduler.service.js');

let dbUp = true;
try { await pingDatabase(); await query('SELECT 1 FROM users LIMIT 1'); } catch { dbUp = false; }
const skip = dbUp ? false : 'database not reachable';

const server = app.listen(0);
const base = `http://127.0.0.1:${server.address().port}/api`;
const email = `it_${Date.now()}@example.test`;
const PASSWORD = 'Test@12345';
let cookie = '';

async function api(method, path, body, { headers = {}, raw = false } = {}) {
  const init = { method, headers: { cookie, ...headers } };
  if (body instanceof FormData) init.body = body;
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers['Content-Type'] = 'application/json'; }
  const res = await fetch(base + path, init);
  const setCookie = res.headers.get('set-cookie');
  if (setCookie?.startsWith('pft_token=')) cookie = setCookie.split(';')[0];
  if (raw) return res;
  const json = await res.json().catch(() => null);
  return { status: res.status, body: json, data: json?.data };
}

const ids = {};
const today = todayISO();
const month = today.slice(0, 7);

before(async () => {
  if (!dbUp) return;
  const r = await api('POST', '/auth/register', { name: 'Integration Tester', email, password: PASSWORD });
  assert.equal(r.status, 201, JSON.stringify(r.body));
});

after(async () => {
  if (dbUp && cookie) await api('DELETE', '/profile', { password: PASSWORD }).catch(() => {});
  server.close();
  await pool.end();
});

test('auth: validation, duplicate email, wrong password, me, logout', { skip }, async () => {
  const bad = await api('POST', '/auth/register', { name: 'x', email: 'nope', password: 'short' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.details.email && bad.body.error.details.password);

  const dup = await api('POST', '/auth/register', { name: 'Someone', email, password: PASSWORD });
  assert.equal(dup.status, 409);

  const saved = cookie;
  const wrong = await api('POST', '/auth/login', { email, password: 'Wrong@1234' });
  assert.equal(wrong.status, 401);
  cookie = saved;

  const me = await api('GET', '/auth/me');
  assert.equal(me.data.user.email, email);
  assert.equal(me.data.user.password_hash, undefined);

  await api('POST', '/auth/logout');
  const out = await fetch(`${base}/auth/me`);
  assert.equal(out.status, 401);
  const login = await api('POST', '/auth/login', { email, password: PASSWORD });
  assert.equal(login.status, 200);
});

test('auth: cross-origin writes are rejected', { skip }, async () => {
  const r = await api('POST', '/categories', { name: 'X', type: 'expense' }, { headers: { Origin: 'https://evil.example' } });
  assert.equal(r.status, 403);
});

test('categories: custom CRUD, system categories are read-only', { skip }, async () => {
  const list = await api('GET', '/categories');
  const system = list.data.find((c) => c.is_system);
  assert.ok(system);
  assert.equal((await api('PUT', `/categories/${system.id}`, { name: 'Hacked' })).status, 403);
  assert.equal((await api('POST', '/categories', { name: system.name, type: system.type })).status, 409);

  const c = await api('POST', '/categories', { name: 'Hobbies', type: 'expense', icon: 'palette', color: '#AA22CC' });
  assert.equal(c.status, 201);
  ids.hobby = c.data.id;
  const u = await api('PUT', `/categories/${ids.hobby}`, { name: 'Hobbies & Crafts' });
  assert.equal(u.data.name, 'Hobbies & Crafts');
  ids.food = list.data.find((x) => x.name === 'Food & Dining').id;
  ids.salary = list.data.find((x) => x.name === 'Salary').id;
});

test('accounts: create, balances, transfer, delete guard, archive', { skip }, async () => {
  const bank = await api('POST', '/accounts', { name: 'Test Bank', type: 'bank', opening_balance: '10000.50' });
  assert.equal(bank.status, 201);
  assert.equal(bank.data.current_balance, '10000.50');
  ids.bank = bank.data.id;
  ids.savings = (await api('POST', '/accounts', { name: 'Test Savings', type: 'bank', is_savings: true })).data.id;
  ids.cash = (await api('POST', '/accounts', { name: 'Test Cash', type: 'cash', opening_balance: 500 })).data.id;

  const bad = await api('POST', '/accounts', { name: 'Bad', type: 'crypto', opening_balance: '1.234' });
  assert.equal(bad.status, 400);
  assert.ok(bad.body.error.details.type && bad.body.error.details.opening_balance);

  const t = await api('POST', '/accounts/transfer', { from_account_id: ids.bank, to_account_id: ids.savings, amount: '2500.25' });
  assert.equal(t.status, 201);
  const list = await api('GET', '/accounts');
  const bal = Object.fromEntries(list.data.accounts.map((a) => [a.id, a.current_balance]));
  assert.equal(bal[ids.bank], '7500.25');
  assert.equal(bal[ids.savings], '2500.25');
  assert.equal(list.data.totals.net_worth, '10500.50');

  const del = await api('DELETE', `/accounts/${ids.bank}`);
  assert.equal(del.status, 409);
  const arch = await api('PUT', `/accounts/${ids.cash}`, { is_archived: true });
  assert.equal(arch.data.is_archived, true);
  const txnOnArchived = await api('POST', '/transactions', { type: 'expense', account_id: ids.cash, category_id: ids.food, amount: '1', txn_date: today, description: 'x' });
  assert.equal(txnOnArchived.status, 400);
  await api('PUT', `/accounts/${ids.cash}`, { is_archived: false });
});

test('isolation: another user\'s ids are rejected', { skip }, async () => {
  const [other] = await query('SELECT id FROM accounts WHERE user_id <> (SELECT id FROM users WHERE email = ?) LIMIT 1', [email]);
  if (!other) return;
  assert.equal((await api('GET', `/accounts/${other.id}`)).status, 404);
  const r = await api('POST', '/transactions', { type: 'expense', account_id: other.id, category_id: ids.food, amount: '1', txn_date: today, description: 'steal' });
  assert.equal(r.status, 400);
  const [otherTxn] = await query('SELECT id FROM transactions WHERE account_id = ? LIMIT 1', [other.id]);
  if (otherTxn) assert.equal((await api('DELETE', `/transactions/${otherTxn.id}`)).status, 404);
});

test('transactions: CRUD, filters, pagination, type/category checks', { skip }, async () => {
  const wrongType = await api('POST', '/transactions', { type: 'income', account_id: ids.bank, category_id: ids.food, amount: '10', txn_date: today, description: 'x' });
  assert.equal(wrongType.status, 400);

  const inc = await api('POST', '/transactions', { type: 'income', account_id: ids.bank, category_id: ids.salary, amount: '50000', txn_date: today, description: 'Salary test' });
  assert.equal(inc.status, 201);
  const exp = await api('POST', '/transactions', { type: 'expense', account_id: ids.bank, category_id: ids.food, amount: '0.10', txn_date: today, description: 'Chai at stall', notes: 'evening' });
  assert.equal(exp.status, 201);
  ids.txn = exp.data.id;
  await api('POST', '/transactions', { type: 'expense', account_id: ids.bank, category_id: ids.food, amount: '0.20', txn_date: today, description: 'Samosa 100%_off' });

  const upd = await api('PUT', `/transactions/${ids.txn}`, { amount: '120.75', description: 'Dinner' });
  assert.equal(upd.data.amount, '120.75');
  assert.equal(upd.data.notes, 'evening');

  const search = await api('GET', '/transactions?q=100%25_&type=expense');
  assert.equal(search.data.length, 1);
  const page = await api('GET', '/transactions?limit=2&page=1&sort=amount_desc');
  assert.equal(page.data.length, 2);
  assert.equal(page.body.meta.total, 4);
  assert.equal(page.data[0].amount, '50000.00');
  const ranged = await api('GET', `/transactions?from=${addDays(today, 1)}`);
  assert.equal(ranged.data.length, 0);
  const totals = (await api('GET', '/transactions?type=expense')).body.meta.totals;
  assert.equal(totals.expense, '120.95'); // 120.75 + 0.20, exact decimal

  // Converting an expense to a transfer clears its category
  const conv = await api('PUT', `/transactions/${ids.txn}`, { type: 'transfer', to_account_id: ids.savings });
  assert.equal(conv.data.category_id, null);
  await api('PUT', `/transactions/${ids.txn}`, { type: 'expense', category_id: ids.food });
});

test('attachments: upload, type check, download, delete', { skip }, async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
  const fd = new FormData();
  fd.append('file', new Blob([png], { type: 'image/png' }), 'receipt.png');
  const up = await api('POST', `/transactions/${ids.txn}/attachments`, fd);
  assert.equal(up.status, 201, JSON.stringify(up.body));

  const bad = new FormData();
  bad.append('file', new Blob(['<script>'], { type: 'text/html' }), 'x.html');
  assert.equal((await api('POST', `/transactions/${ids.txn}/attachments`, bad)).status, 400);

  const dl = await api('GET', `/attachments/${up.data.id}`, undefined, { raw: true });
  assert.equal(dl.status, 200);
  assert.equal(dl.headers.get('content-type'), 'image/png');
  assert.equal((await api('DELETE', `/attachments/${up.data.id}`)).status, 200);
});

test('budgets: alerts fire once at threshold and 100%, re-arm on change', { skip }, async () => {
  const b = await api('POST', '/budgets', { category_id: ids.food, month, amount: '200' });
  assert.equal(b.status, 201);
  ids.budget = b.data.id;
  assert.equal((await api('POST', '/budgets', { category_id: ids.food, month, amount: '300' })).status, 409);

  // 120.95 / 200 = 60%: no alert yet
  let notes = (await api('GET', '/notifications?type=budget_alert')).data;
  assert.equal(notes.length, 0);

  await api('POST', '/transactions', { type: 'expense', account_id: ids.bank, category_id: ids.food, amount: '45', txn_date: today, description: 'Lunch' });
  notes = (await api('GET', '/notifications?type=budget_alert')).data;
  assert.equal(notes.length, 1);
  assert.match(notes[0].title, /80%/);

  // Another expense still in the 80–100% band must not create a duplicate
  await api('POST', '/transactions', { type: 'expense', account_id: ids.bank, category_id: ids.food, amount: '1', txn_date: today, description: 'Candy' });
  assert.equal((await api('GET', '/notifications?type=budget_alert')).data.length, 1);

  const big = await api('POST', '/transactions', { type: 'expense', account_id: ids.bank, category_id: ids.food, amount: '100', txn_date: today, description: 'Party' });
  notes = (await api('GET', '/notifications?type=budget_alert')).data;
  assert.equal(notes.length, 2);
  assert.match(notes[0].title, /exceeded/);

  const list = await api('GET', `/budgets?month=${month}`);
  const row = list.data.budgets.find((x) => x.id === ids.budget);
  assert.equal(row.spent, '266.95');
  assert.equal(row.status, 'exceeded');
  assert.equal(row.remaining, '-66.95');

  // Deleting the big expense drops below 100%: the flag is cleared
  await api('DELETE', `/transactions/${big.data.id}`);
  const [flags] = await query('SELECT alert_100_sent_at FROM budgets WHERE id = ?', [ids.budget]);
  assert.equal(flags.alert_100_sent_at, null);

  const planner = await api('GET', `/budgets/planner?month=${month}`);
  assert.equal(planner.status, 200);
  const copy = await api('POST', '/budgets/copy', { from_month: month, to_month: `${Number(month.slice(0, 4)) + 1}${month.slice(4)}` });
  assert.equal(copy.data.copied, 1);
});

test('goals: contributions with transfer, completion notification', { skip }, async () => {
  const g = await api('POST', '/goals', { name: 'Bike', target_amount: '1000', account_id: ids.savings, initial_amount: '100' });
  assert.equal(g.status, 201);
  ids.goal = g.data.id;
  const c = await api('POST', `/goals/${ids.goal}/contributions`, { amount: '400', from_account_id: ids.bank, note: 'Bonus' });
  assert.equal(c.status, 201);
  assert.equal(c.data.completed, false);
  let goal = (await api('GET', `/goals/${ids.goal}`)).data;
  assert.equal(goal.saved, '500.00');
  assert.equal(goal.percent, '50.0');
  assert.equal(goal.contributions[0].transaction_id !== null, true);

  const done = await api('POST', `/goals/${ids.goal}/contributions`, { amount: '500' });
  assert.equal(done.data.completed, true);
  goal = (await api('GET', `/goals/${ids.goal}`)).data;
  assert.equal(goal.status, 'completed');
  const notes = (await api('GET', '/notifications?type=goal')).data;
  assert.ok(notes.some((n) => /Goal reached/.test(n.title)));

  // Removing a contribution re-opens the goal
  await api('DELETE', `/goals/${ids.goal}/contributions/${done.data.id}`);
  assert.equal((await api('GET', `/goals/${ids.goal}`)).data.status, 'active');
});

test('loans: EMI calculator, payments split, prepayment, closing', { skip }, async () => {
  const calc = await api('POST', '/loans/calculate', { principal: '600000', annual_interest_rate: '9.5', tenure_months: 60 });
  assert.equal(calc.data.emi, '12601.12');
  assert.equal(calc.data.schedule.length, 60);

  const l = await api('POST', '/loans', {
    name: 'Phone loan', principal: '12000', annual_interest_rate: '12', tenure_months: 12, start_date: addDays(today, -40), emi_day: 5, account_id: ids.bank,
  });
  assert.equal(l.status, 201);
  ids.loan = l.data.id;
  let loan = (await api('GET', `/loans/${ids.loan}`)).data;
  assert.equal(loan.emi_amount, '1066.19');
  assert.equal(loan.outstanding, '12000.00');

  const p1 = await api('POST', `/loans/${ids.loan}/payments`, { record_transaction: true });
  assert.equal(p1.status, 201);
  assert.equal(p1.data.interest, '120.00'); // 12000 × 1%
  assert.equal(p1.data.principal, '946.19');
  loan = (await api('GET', `/loans/${ids.loan}`)).data;
  assert.equal(loan.outstanding, '11053.81');
  assert.equal(loan.payments_made, 1);
  assert.ok(loan.payments[0].transaction_id);

  const pre = await api('POST', `/loans/${ids.loan}/payments`, { amount: '5000', is_prepayment: true });
  assert.equal(pre.data.interest, '0.00');
  loan = (await api('GET', `/loans/${ids.loan}`)).data;
  assert.equal(loan.outstanding, '6053.81');
  assert.ok(loan.remaining_months < 11);

  assert.equal((await api('PUT', `/loans/${ids.loan}`, { principal: '20000' })).status, 400);

  const close = await api('POST', `/loans/${ids.loan}/payments`, { amount: '999999', is_prepayment: true });
  assert.equal(close.data.closed, true);
  assert.equal(close.data.amount, '6053.81');
  assert.equal((await api('GET', `/loans/${ids.loan}`)).data.status, 'closed');

  // Undo the closing payment re-opens the loan
  await api('DELETE', `/loans/${ids.loan}/payments/${close.data.id}`);
  assert.equal((await api('GET', `/loans/${ids.loan}`)).data.status, 'active');
  assert.equal((await api('DELETE', `/loans/${ids.loan}/payments/${p1.data.id}`)).status, 400);
});

test('recurring + scheduler: catch-up posting, loan auto-pay, idempotent', { skip }, async () => {
  const start = addDays(today, -2);
  const r = await api('POST', '/recurring', {
    type: 'expense', account_id: ids.bank, category_id: ids.hobby, amount: '10', description: 'Daily paper', frequency: 'daily', start_date: start,
  });
  assert.equal(r.status, 201);
  const posted = (await api('GET', `/transactions?category_id=${ids.hobby}`)).data;
  assert.equal(posted.length, 3); // start, start+1, today
  await runScheduledJobs({ userId: (await api('GET', '/auth/me')).data.user.id });
  assert.equal((await api('GET', `/transactions?category_id=${ids.hobby}`)).data.length, 3);

  const rules = (await api('GET', '/recurring')).data;
  const rule = rules.find((x) => x.description === 'Daily paper');
  assert.equal(rule.next_run_date, addDays(today, 1));

  // A loan with auto-pay whose first EMI is today gets paid by the scheduler
  const loanStart = (() => { const d = new Date(`${today}T00:00:00`); d.setMonth(d.getMonth() - 1); return d; })();
  const day = Math.min(Number(today.slice(8)), 28);
  if (day === Number(today.slice(8))) {
    const iso = `${loanStart.getFullYear()}-${String(loanStart.getMonth() + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    const al = await api('POST', '/loans', { name: 'Auto loan', principal: '5000', annual_interest_rate: '0', tenure_months: 5, start_date: iso, emi_day: day, account_id: ids.bank, auto_pay: true });
    assert.equal(al.status, 201);
    await api('POST', '/recurring/run');
    const loan = (await api('GET', `/loans/${al.data.id}`)).data;
    assert.equal(loan.payments_made, 1);
    assert.equal(loan.outstanding, '4000.00');
    assert.ok(loan.payments[0].transaction_id);
    // Managed rules cannot be edited directly
    assert.equal((await api('PUT', `/recurring/${loan.recurring_rule_id}`, { amount: '1' })).status, 400);
  }
});

test('subscriptions: auto-post rule, reminders, pause', { skip }, async () => {
  const s = await api('POST', '/subscriptions', {
    name: 'StreamBox', amount: '199', billing_cycle: 'monthly', next_billing_date: addDays(today, 2), account_id: ids.bank, auto_post: true, reminder_days_before: 3,
  });
  assert.equal(s.status, 201);
  await api('POST', '/recurring/run');
  const notes = (await api('GET', '/notifications?type=subscription_reminder')).data;
  assert.equal(notes.length, 1);
  await api('POST', '/recurring/run');
  assert.equal((await api('GET', '/notifications?type=subscription_reminder')).data.length, 1);

  const list = (await api('GET', '/subscriptions')).data;
  const sub = list.subscriptions.find((x) => x.id === s.data.id);
  assert.equal(sub.auto_post, true);
  assert.equal(list.totals.monthly, '199.00');

  await api('PUT', `/subscriptions/${s.data.id}`, { status: 'paused' });
  const [rule] = await query('SELECT is_active FROM recurring_rules WHERE id = ?', [sub.recurring_rule_id]);
  assert.equal(rule.is_active, 0);
  assert.equal((await api('DELETE', `/subscriptions/${s.data.id}`)).status, 200);
});

test('reports, dashboard, insights respond with consistent totals', { skip }, async () => {
  const sum = await api('GET', `/reports/summary?from=${monthStart(today)}&to=${today}`);
  const tx = await api('GET', `/transactions?from=${monthStart(today)}&to=${today}&limit=1`);
  assert.equal(sum.data.totals.income, tx.body.meta.totals.income);
  assert.equal(sum.data.totals.expense, tx.body.meta.totals.expense);

  const csv = await api('GET', `/reports/export.csv?from=${monthStart(today)}&to=${today}`, undefined, { raw: true });
  const text = await csv.text();
  assert.match(csv.headers.get('content-disposition'), /attachment/);
  assert.ok(text.includes('Samosa 100%_off'));

  const dash = await api('GET', '/dashboard');
  assert.equal(dash.status, 200);
  assert.equal(dash.data.summary.income, sum.data.totals.income);
  const ins = await api('GET', '/insights');
  assert.equal(ins.status, 200);
  assert.equal(ins.data.disclaimer, 'Informational only. Not financial advice.');
});

test('notifications: mark read, mark all, delete', { skip }, async () => {
  const list = await api('GET', '/notifications');
  assert.ok(list.data.length > 0);
  await api('PATCH', `/notifications/${list.data[0].id}/read`);
  assert.equal((await api('GET', '/notifications/unread-count')).data.unread, list.body.meta.unread - (list.data[0].is_read ? 0 : 1));
  await api('POST', '/notifications/read-all');
  assert.equal((await api('GET', '/notifications/unread-count')).data.unread, 0);
  assert.equal((await api('DELETE', `/notifications/${list.data[0].id}`)).status, 200);
});

test('profile: update, change password, password reset flow', { skip }, async () => {
  const p = await api('PUT', '/profile', { name: 'Renamed Tester', monthly_income_target: '60000' });
  assert.equal(p.data.user.name, 'Renamed Tester');
  assert.equal(p.data.user.monthly_income_target, '60000.00');

  assert.equal((await api('PUT', '/profile/password', { current_password: 'Nope@1234', new_password: 'Better@123' })).status, 400);
  assert.equal((await api('PUT', '/profile/password', { current_password: PASSWORD, new_password: 'Better@123' })).status, 200);

  const forgot = await api('POST', '/auth/forgot-password', { email });
  const token = new URL(forgot.data.devResetUrl).searchParams.get('token');
  const unknown = await api('POST', '/auth/forgot-password', { email: 'nobody@example.test' });
  assert.equal(unknown.data.message, forgot.data.message); // no account enumeration

  assert.equal((await api('POST', '/auth/reset-password', { token, password: PASSWORD })).status, 200);
  assert.equal((await api('POST', '/auth/reset-password', { token, password: PASSWORD })).status, 400); // single use
  assert.equal((await api('POST', '/auth/login', { email, password: PASSWORD })).status, 200);
});

test('admin routes are forbidden to normal users', { skip }, async () => {
  assert.equal((await api('GET', '/admin/users')).status, 403);
});
