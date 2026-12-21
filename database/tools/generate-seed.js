#!/usr/bin/env node
/**
 * Generates database/seed.sql with six full months of realistic demo data
 * (June–November 2026) plus December 2026 up to the 20th.
 *
 *   cd server && npm run seed:generate
 *
 * Deterministic: a seeded PRNG means the output is identical on every run.
 * All money is handled as BigInt paise via server/utils/money.js, and the
 * car-loan schedule comes from server/utils/finance.js, so the seeded EMI
 * data matches exactly what the API will calculate.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const serverDir = path.join(root, 'server');
const requireFromServer = createRequire(path.join(serverDir, 'package.json'));
const bcrypt = requireFromServer('bcrypt');
const { toPaise, fromPaise } = await import(pathToFileURL(path.join(serverDir, 'utils/money.js')));
const { calculateEmi, buildAmortizationSchedule } = await import(pathToFileURL(path.join(serverDir, 'utils/finance.js')));

// ---------------------------------------------------------------- helpers
let seed = 20260601;
function rand() { // mulberry32
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const randInt = (min, max) => min + Math.floor(rand() * (max - min + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
/** Random rupee amount between min and max, rounded to `step` rupees. Returns BigInt paise. */
const amt = (min, max, step = 10) => BigInt(Math.round(randInt(min, max) / step) * step) * 100n;
const rs = (rupees) => BigInt(rupees) * 100n;
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/\\/g, '\\\\').replace(/'/g, "''")}'`);
const money = (p) => `'${fromPaise(p)}'`;
const pad = (n) => String(n).padStart(2, '0');
const ymd = (y, m, d) => `${y}-${pad(m)}-${pad(d)}`;
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();

const DEMO_PASSWORD = 'Demo@12345';
const ADMIN_PASSWORD = 'Admin@12345';
const hash = (pw) => bcrypt.hashSync(pw, 12);

// ---------------------------------------------------------------- calendar
const MONTHS = [
  [2026, 6], [2026, 7], [2026, 8], [2026, 9], [2026, 10], [2026, 11], [2026, 12],
];
const LAST_DAY_DEC = 20; // "today" for the demo is 2026-12-21

// ---------------------------------------------------------------- users
const users = [
  { id: 1, name: 'System Administrator', email: 'admin@financetracker.test', role: 'admin', status: 'active', pw: ADMIN_PASSWORD, created: '2026-05-01 09:00:00', login: '2026-12-20 18:42:00' },
  { id: 2, name: 'Aarav Sharma', email: 'demo@financetracker.test', role: 'user', status: 'active', pw: DEMO_PASSWORD, created: '2026-05-28 10:15:00', login: '2026-12-20 21:05:00' },
  { id: 3, name: 'Priya Nair', email: 'priya@financetracker.test', role: 'user', status: 'active', pw: DEMO_PASSWORD, created: '2026-08-14 12:30:00', login: '2026-12-18 08:10:00' },
  { id: 4, name: 'Rohan Mehta', email: 'rohan@financetracker.test', role: 'user', status: 'active', pw: DEMO_PASSWORD, created: '2026-10-02 16:45:00', login: '2026-12-15 19:22:00' },
  { id: 5, name: 'Sneha Iyer', email: 'sneha@financetracker.test', role: 'user', status: 'disabled', pw: DEMO_PASSWORD, created: '2026-07-09 11:05:00', login: '2026-09-01 10:00:00' },
];

// ---------------------------------------------------------------- categories (system)
const categories = [
  // income
  [1, 'Salary', 'income', 'briefcase', '#10B981'],
  [2, 'Freelance', 'income', 'laptop', '#14B8A6'],
  [3, 'Interest', 'income', 'landmark', '#06B6D4'],
  [4, 'Refunds', 'income', 'rotate-ccw', '#0EA5E9'],
  [5, 'Other Income', 'income', 'plus-circle', '#22C55E'],
  // expense
  [6, 'Food & Dining', 'expense', 'utensils', '#F97316'],
  [7, 'Groceries', 'expense', 'shopping-basket', '#84CC16'],
  [8, 'Rent', 'expense', 'home', '#6366F1'],
  [9, 'Utilities', 'expense', 'zap', '#EAB308'],
  [10, 'Transport', 'expense', 'bus', '#0EA5E9'],
  [11, 'Fuel', 'expense', 'fuel', '#F59E0B'],
  [12, 'Shopping', 'expense', 'shopping-bag', '#EC4899'],
  [13, 'Entertainment', 'expense', 'clapperboard', '#A855F7'],
  [14, 'Health', 'expense', 'heart-pulse', '#EF4444'],
  [15, 'Education', 'expense', 'graduation-cap', '#3B82F6'],
  [16, 'Subscriptions', 'expense', 'repeat', '#8B5CF6'],
  [17, 'EMI & Loans', 'expense', 'landmark', '#64748B'],
  [18, 'Insurance', 'expense', 'shield-check', '#0D9488'],
  [19, 'Travel', 'expense', 'plane', '#06B6D4'],
  [20, 'Personal Care', 'expense', 'sparkles', '#F472B6'],
  [21, 'Gifts & Donations', 'expense', 'gift', '#E11D48'],
  [22, 'Other Expense', 'expense', 'circle-ellipsis', '#94A3B8'],
];
const C = Object.fromEntries(categories.map(([id, name]) => [name, id]));
const CUSTOM_PET_CATEGORY = 23; // user 2's own category

// ---------------------------------------------------------------- accounts
const accounts = [
  // id, user, name, type, institution, last4, opening, limit, is_savings, color
  [1, 2, 'HDFC Salary Account', 'bank', 'HDFC Bank', '4821', rs(42500), null, 0, '#2563EB'],
  [2, 2, 'SBI Savings', 'bank', 'State Bank of India', '1907', rs(118000), null, 1, '#0D9488'],
  [3, 2, 'Cash Wallet', 'cash', null, null, rs(2500), null, 0, '#16A34A'],
  [4, 2, 'Google Pay (UPI)', 'upi', 'HDFC Bank', null, rs(1200), null, 0, '#7C3AED'],
  [5, 2, 'ICICI Amazon Pay Card', 'card', 'ICICI Bank', '3006', rs(0), rs(150000), 0, '#EA580C'],
  [6, 3, 'Axis Bank Account', 'bank', 'Axis Bank', '7712', rs(64000), null, 0, '#2563EB'],
  [7, 3, 'Cash', 'cash', null, null, rs(1500), null, 0, '#16A34A'],
  [8, 4, 'Kotak 811', 'bank', 'Kotak Mahindra Bank', '5540', rs(38000), null, 0, '#DC2626'],
  [9, 5, 'Paytm Wallet', 'wallet', 'Paytm', null, rs(900), null, 0, '#0EA5E9'],
];
const A = { HDFC: 1, SBI: 2, CASH: 3, UPI: 4, CARD: 5 };
const balance = new Map(accounts.map((a) => [a[0], a[6]]));

// ---------------------------------------------------------------- recurring rules
const recurringRules = [
  // id, user, account, category, type, amount, description, freq, start, next
  [1, 2, A.HDFC, C['Salary'], 'income', rs(85000), 'Salary — Infosys Ltd', 'monthly', '2026-06-01', '2027-01-01'],
  [2, 2, A.HDFC, C['Rent'], 'expense', rs(18000), 'House rent — Koramangala flat', 'monthly', '2026-06-03', '2027-01-03'],
  [3, 2, A.HDFC, C['EMI & Loans'], 'expense', null /* EMI set below */, 'Car loan EMI — HDFC Bank', 'monthly', '2026-06-10', '2027-01-10'],
  [4, 2, A.HDFC, C['Utilities'], 'expense', rs(999), 'ACT Fibernet broadband', 'monthly', '2026-06-06', '2027-01-06'],
  [5, 2, A.CARD, C['Subscriptions'], 'expense', rs(649), 'Netflix Standard', 'monthly', '2026-06-15', '2027-01-15'],
  [6, 2, A.CARD, C['Subscriptions'], 'expense', rs(119), 'Spotify Premium', 'monthly', '2026-06-20', '2027-01-20'],
  [7, 2, A.UPI, C['Health'], 'expense', rs(1500), 'Cult.fit gym membership', 'monthly', '2026-06-01', '2027-01-01'],
  [8, 2, A.CARD, C['Subscriptions'], 'expense', rs(75), 'iCloud+ 50 GB', 'monthly', '2026-06-05', '2027-01-05'],
  [9, 2, A.CARD, C['Subscriptions'], 'expense', rs(1499), 'Amazon Prime (annual)', 'yearly', '2026-09-12', '2027-09-12'],
];

// ---------------------------------------------------------------- car loan
const LOAN = { principal: '600000.00', rate: '9.50', tenure: 60, start: '2026-05-10' };
const LOAN_EMI = calculateEmi(LOAN.principal, LOAN.rate, LOAN.tenure);
const LOAN_SCHEDULE = buildAmortizationSchedule(LOAN.principal, LOAN.rate, LOAN.tenure, LOAN_EMI);
recurringRules[2][5] = toPaise(LOAN_EMI);

// ---------------------------------------------------------------- transactions
const txns = [];
let txnId = 0;
function add({ user = 2, account, to = null, category = null, rule = null, type, amount, date, desc, notes = null, method = null }) {
  if (amount <= 0n) throw new Error(`Non-positive amount for ${desc}`);
  const id = ++txnId;
  txns.push({ id, user, account, to, category, rule, type, amount, date, desc, notes, method });
  if (type === 'income') balance.set(account, balance.get(account) + amount);
  else if (type === 'expense') balance.set(account, balance.get(account) - amount);
  else { balance.set(account, balance.get(account) - amount); balance.set(to, balance.get(to) + amount); }
  return id;
}
const METHOD = { [A.HDFC]: 'netbanking', [A.SBI]: 'netbanking', [A.CASH]: 'cash', [A.UPI]: 'upi', [A.CARD]: 'card' };

/** Spend from a preferred account, falling back to the bank if a wallet would go negative. */
function spend(preferred, category, amount, date, desc, notes = null) {
  let account = preferred;
  if ((account === A.CASH || account === A.UPI) && balance.get(account) - amount < 0n) account = A.HDFC;
  return add({ account, category, type: 'expense', amount, date, desc, notes, method: METHOD[account] });
}

const dining = ['Swiggy — Meghana Foods', 'Zomato — Truffles', 'Starbucks', 'Chai Point', 'Third Wave Coffee', 'Domino\'s Pizza', 'Office canteen', 'Rameshwaram Cafe', 'Burger King', 'Dinner with friends — Toit'];
const groceries = ['BigBasket order', 'Zepto groceries', 'Blinkit essentials', 'DMart weekly shop', 'More Supermarket', 'Local vegetable vendor'];
const transport = ['Namma Metro recharge', 'Uber ride', 'Ola auto', 'Rapido bike', 'BMTC bus pass'];
const shopping = ['Amazon — household items', 'Myntra — clothing', 'Decathlon', 'Croma accessories', 'IKEA', 'Flipkart order'];
const fun = ['PVR movie tickets', 'BookMyShow event', 'Steam game', 'Bowling at Smaaash', 'Comedy show tickets'];
const health = ['Apollo Pharmacy', 'Practo consultation', 'Diagnostic lab test', 'Dental check-up'];
const care = ['Haircut — Toni&Guy', 'Nykaa order', 'Urban Company salon'];

const loanPayments = [];
const contributions = [];
let cardOwedAtMonthStart = 0n;

for (const [y, m] of MONTHS) {
  const lastDay = y === 2026 && m === 12 ? LAST_DAY_DEC : daysIn(y, m);
  const d = (day) => ymd(y, m, Math.min(day, lastDay));
  const inMonth = (day) => day <= lastDay;
  const cardBefore = -balance.get(A.CARD);
  cardOwedAtMonthStart = cardBefore;

  // Income
  add({ account: A.HDFC, category: C['Salary'], rule: 1, type: 'income', amount: rs(85000), date: d(1), desc: 'Salary — Infosys Ltd', method: 'neft' });
  if (m === 7) add({ account: A.HDFC, category: C['Freelance'], type: 'income', amount: rs(12000), date: d(18), desc: 'Freelance — landing page for Kavya Studio', method: 'upi' });
  if (m === 10) add({ account: A.HDFC, category: C['Freelance'], type: 'income', amount: rs(18500), date: d(22), desc: 'Freelance — React dashboard project', method: 'neft' });
  if (m === 9) add({ account: A.SBI, category: C['Interest'], type: 'income', amount: toPaise('1284.00'), date: d(30), desc: 'Savings interest Q2', method: 'auto' });
  if (m === 8) add({ account: A.CARD, category: C['Refunds'], type: 'income', amount: rs(1299), date: d(21), desc: 'Myntra refund — returned jacket', method: 'card' });
  if (m === 12) add({ account: A.HDFC, category: C['Other Income'], type: 'income', amount: rs(5000), date: d(15), desc: 'Year-end performance bonus (spot award)', method: 'neft' });

  // Gym (1st) and fixed obligations
  add({ account: A.UPI, category: C['Health'], rule: 7, type: 'expense', amount: rs(1500), date: d(1), desc: 'Cult.fit gym membership', method: 'upi' });
  add({ account: A.HDFC, to: A.UPI, type: 'transfer', amount: rs(12000), date: d(2), desc: 'Top-up Google Pay balance', method: 'imps' });
  add({ account: A.HDFC, category: C['Rent'], rule: 2, type: 'expense', amount: rs(18000), date: d(3), desc: 'House rent — Koramangala flat', method: 'netbanking' });
  add({ account: A.HDFC, to: A.CASH, type: 'transfer', amount: rs(3000), date: d(4), desc: 'ATM withdrawal', method: 'atm' });
  add({ account: A.CARD, category: C['Subscriptions'], rule: 8, type: 'expense', amount: rs(75), date: d(5), desc: 'iCloud+ 50 GB', method: 'card' });
  add({ account: A.HDFC, category: C['Utilities'], rule: 4, type: 'expense', amount: rs(999), date: d(6), desc: 'ACT Fibernet broadband', method: 'autopay' });
  if (inMonth(8)) add({ account: A.HDFC, category: C['Utilities'], type: 'expense', amount: amt(1350, m >= 10 ? 1900 : 2650), date: d(8), desc: 'BESCOM electricity bill', method: 'upi' });
  if (inMonth(9)) spend(A.UPI, C['Utilities'], rs(399), d(9), 'Jio postpaid');

  // Car EMI on the 10th
  if (inMonth(10)) {
    const idx = loanPayments.length;
    const row = LOAN_SCHEDULE[idx];
    const tid = add({ account: A.HDFC, category: C['EMI & Loans'], rule: 3, type: 'expense', amount: toPaise(row.payment), date: d(10), desc: 'Car loan EMI — HDFC Bank', method: 'ecs' });
    loanPayments.push({ id: idx + 1, tid, date: d(10), ...row });
  }

  // Pay last month's credit-card bill on the 12th
  if (inMonth(12) && cardBefore > 0n) {
    add({ account: A.HDFC, to: A.CARD, type: 'transfer', amount: cardBefore, date: d(12), desc: 'ICICI credit card bill payment', method: 'netbanking' });
  }

  if (inMonth(15)) add({ account: A.CARD, category: C['Subscriptions'], rule: 5, type: 'expense', amount: rs(649), date: d(15), desc: 'Netflix Standard', method: 'card' });
  if (inMonth(20)) add({ account: A.CARD, category: C['Subscriptions'], rule: 6, type: 'expense', amount: rs(119), date: d(20), desc: 'Spotify Premium', method: 'card' });
  if (m === 9) add({ account: A.CARD, category: C['Subscriptions'], rule: 9, type: 'expense', amount: rs(1499), date: d(12), desc: 'Amazon Prime (annual)', method: 'card' });

  // Variable spending, spread across the month
  const spread = (count, fn) => {
    for (let i = 0; i < count; i++) {
      const day = randInt(1, lastDay);
      fn(d(day));
    }
  };
  const scale = lastDay / daysIn(y, m);
  const n = (min, max) => Math.max(1, Math.round(randInt(min, max) * scale));

  spread(n(10, 14), (dt) => spend(pick([A.UPI, A.UPI, A.CARD, A.CASH]), C['Food & Dining'], amt(140, m === 11 ? 1600 : 1250), dt, pick(dining)));
  spread(n(4, 6), (dt) => spend(pick([A.UPI, A.CARD]), C['Groceries'], amt(550, 2300), dt, pick(groceries)));
  spread(n(10, 14), (dt) => spend(pick([A.UPI, A.UPI, A.CASH]), C['Transport'], amt(40, 420), dt, pick(transport)));
  spread(n(2, 3), (dt) => spend(A.CARD, C['Fuel'], amt(1200, 2400, 50), dt, pick(['Indian Oil — petrol', 'HP petrol pump', 'Shell — petrol'])));
  spread(n(2, 3), (dt) => spend(A.CARD, C['Shopping'], amt(450, 3800), dt, pick(shopping)));
  spread(n(2, 3), (dt) => spend(pick([A.CARD, A.UPI]), C['Entertainment'], amt(220, 1300), dt, pick(fun)));
  spread(n(1, 2), (dt) => spend(pick([A.UPI, A.CASH]), C['Health'], amt(250, 1800), dt, pick(health)));
  spread(1, (dt) => spend(pick([A.UPI, A.CARD]), C['Personal Care'], amt(350, 1400), dt, pick(care)));
  spread(1, (dt) => spend(A.UPI, CUSTOM_PET_CATEGORY, amt(400, 1600), dt, pick(['Heads Up For Tails — dog food', 'Vet visit — Bruno', 'Pet grooming'])));

  // One-off and seasonal items (good material for insights)
  if (m === 6) spend(A.HDFC, C['Education'], rs(4999), d(14), 'Udemy — System Design course bundle');
  if (m === 7) spend(A.HDFC, C['Insurance'], rs(14500), d(11), 'Star Health family floater — annual premium');
  if (m === 8) {
    spend(A.UPI, C['Gifts & Donations'], rs(3000), d(9), 'Raksha Bandhan gift for sister');
    spend(A.CARD, C['Travel'], rs(9800), d(16), 'Coorg weekend trip — homestay + travel');
  }
  if (m === 10) {
    // Deliberate outlier for unusual-spending detection
    spend(A.CARD, C['Shopping'], rs(32490), d(19), 'Samsung front-load washing machine', 'Diwali sale purchase');
    spend(A.UPI, C['Gifts & Donations'], rs(2100), d(24), 'Diwali sweets & gifts for family');
  }
  if (m === 11) {
    spend(A.HDFC, C['Gifts & Donations'], rs(5000), d(3), 'Donation — Akshaya Patra Foundation');
    spend(A.CARD, C['Travel'], rs(6400), d(21), 'Flight BLR → COK for cousin\'s wedding');
  }
  if (m === 12) spend(A.CARD, C['Shopping'], rs(7499), d(14), 'Christmas & year-end shopping');

  // Savings-goal contributions on the 25th (transfer to SBI Savings)
  if (inMonth(25)) {
    const plan = [[1, rs(8000), 'Emergency fund — monthly'], [2, rs(5000), 'Goa trip fund']];
    if (m >= 8) plan.push([3, rs(5000), 'MacBook fund']);
    for (const [goalId, amount, desc] of plan) {
      const tid = add({ account: A.HDFC, to: A.SBI, type: 'transfer', amount, date: d(25), desc: `Transfer to savings — ${desc}`, method: 'imps' });
      contributions.push({ goalId, amount, date: d(25), tid, note: desc });
    }
  }
}

// A few transactions for user 3 so the admin panel shows several active users
// (Admin can see counts only — never these records.)
const p3 = [
  ['2026-11-01', 6, C['Salary'], 'income', rs(62000), 'Salary — Wipro'],
  ['2026-11-04', 6, C['Rent'], 'expense', rs(14000), 'Rent — Indiranagar PG'],
  ['2026-11-09', 7, C['Groceries'], 'expense', rs(860), 'Vegetables & fruits'],
  ['2026-11-17', 6, C['Shopping'], 'expense', rs(2450), 'Myntra order'],
  ['2026-12-01', 6, C['Salary'], 'income', rs(62000), 'Salary — Wipro'],
  ['2026-12-04', 6, C['Rent'], 'expense', rs(14000), 'Rent — Indiranagar PG'],
  ['2026-12-11', 7, C['Food & Dining'], 'expense', rs(540), 'Lunch with team'],
];
for (const [date, account, category, type, amount, desc] of p3) {
  add({ user: 3, account, category, type, amount, date, desc, method: account === 7 ? 'cash' : 'upi' });
}
add({ user: 4, account: 8, category: C['Salary'], type: 'income', amount: rs(54000), date: '2026-12-01', desc: 'Salary — Freshworks', method: 'neft' });

// ---------------------------------------------------------------- checks
for (const [id] of accounts) {
  if (id !== A.CARD && balance.get(id) < 0n) throw new Error(`Account ${id} went negative: ${fromPaise(balance.get(id))}`);
}
txns.sort((a, b) => (a.date === b.date ? a.id - b.id : a.date < b.date ? -1 : 1));
// Re-number ids in date order so lists look natural, remapping linked records.
const remap = new Map();
txns.forEach((t, i) => { remap.set(t.id, i + 1); t.id = i + 1; });
loanPayments.forEach((lp) => { lp.tid = remap.get(lp.tid); });
contributions.forEach((c) => { c.tid = remap.get(c.tid); });

// ---------------------------------------------------------------- budgets + alerts
const budgetPlan = [
  [null, rs(82000)], [C['Food & Dining'], rs(9000)], [C['Groceries'], rs(7500)], [C['Transport'], rs(3000)],
  [C['Shopping'], rs(7500)], [C['Entertainment'], rs(2500)], [C['Utilities'], rs(4200)], [C['Fuel'], rs(5000)],
];
const budgets = [];
const notifications = [];
const catName = Object.fromEntries(categories.map(([id, name]) => [id, name]));
let budgetId = 0;
for (const [y, m] of MONTHS) {
  const month = ymd(y, m, 1);
  const prefix = `${y}-${pad(m)}`;
  for (const [categoryId, limit] of budgetPlan) {
    const spent = txns
      .filter((t) => t.user === 2 && t.type === 'expense' && t.date.startsWith(prefix) && (categoryId === null || t.category === categoryId))
      .reduce((s, t) => s + t.amount, 0n);
    const id = ++budgetId;
    const pct = Number((spent * 10000n) / limit) / 100; // display only
    const label = categoryId === null ? 'Overall monthly' : catName[categoryId];
    let sent80 = null; let sent100 = null;
    // Find the date the threshold was crossed for realistic alert timestamps
    const crossing = (threshold) => {
      let running = 0n;
      for (const t of txns) {
        if (t.user !== 2 || t.type !== 'expense' || !t.date.startsWith(prefix)) continue;
        if (categoryId !== null && t.category !== categoryId) continue;
        running += t.amount;
        if (running * 100n >= limit * BigInt(threshold)) return t.date;
      }
      return null;
    };
    const d80 = crossing(80); const d100 = crossing(100);
    if (d80) {
      sent80 = `${d80} 20:00:00`;
      notifications.push({ type: 'budget_alert', severity: 'warning', title: `${label} budget at 80%`, message: `You've used 80% of your ${label.toLowerCase()} budget of ₹${fromPaise(limit)} for ${prefix}.`, link: '/budgets', refType: 'budget', refId: id, key: `budget:${id}:80`, created: sent80, read: prefix !== '2026-12' });
    }
    if (d100) {
      sent100 = `${d100} 20:05:00`;
      notifications.push({ type: 'budget_alert', severity: 'danger', title: `${label} budget exceeded`, message: `You've spent ₹${fromPaise(spent)} against a ₹${fromPaise(limit)} ${label.toLowerCase()} budget for ${prefix} (${pct.toFixed(0)}%).`, link: '/budgets', refType: 'budget', refId: id, key: `budget:${id}:100`, created: sent100, read: prefix !== '2026-12' });
    }
    budgets.push({ id, categoryId, month, limit, sent80, sent100 });
  }
}

// Reminders and goal notifications
notifications.push(
  { type: 'emi_reminder', severity: 'info', title: 'Car loan EMI due on 10 Dec', message: `Your HDFC car loan EMI of ₹${LOAN_EMI} is due on 2026-12-10.`, link: '/loans', refType: 'loan', refId: 1, key: 'emi:1:2026-12-10', created: '2026-12-07 09:00:00', read: true },
  { type: 'emi_reminder', severity: 'info', title: 'Car loan EMI due on 10 Jan', message: `Your HDFC car loan EMI of ₹${LOAN_EMI} is due on 2027-01-10.`, link: '/loans', refType: 'loan', refId: 1, key: 'emi:1:2027-01-10', created: '2026-12-20 09:00:00', read: false },
  { type: 'subscription_reminder', severity: 'info', title: 'Spotify Premium renews soon', message: 'Spotify Premium (₹119.00) renews on 2026-12-20.', link: '/subscriptions', refType: 'subscription', refId: 2, key: 'sub:2:2026-12-20', created: '2026-12-17 09:00:00', read: true },
  { type: 'subscription_reminder', severity: 'info', title: 'Cult.fit renews on 1 Jan', message: 'Cult.fit gym membership (₹1500.00) renews on 2027-01-01.', link: '/subscriptions', refType: 'subscription', refId: 4, key: 'sub:4:2027-01-01', created: '2026-12-20 09:05:00', read: false },
  { type: 'goal', severity: 'success', title: 'Goa trip fund is 50% there', message: 'You have saved half of your ₹40,000 Goa trip target. Keep going!', link: '/goals', refType: 'goal', refId: 2, key: 'goal:2:50', created: '2026-09-25 20:00:00', read: true },
  { type: 'system', severity: 'info', title: 'Welcome to Finance Tracker', message: 'Your accounts are set up. Add transactions to see insights on your dashboard.', link: '/dashboard', refType: null, refId: null, key: 'welcome', created: '2026-05-28 10:16:00', read: true },
);

// ---------------------------------------------------------------- goals
const goalOpening = { 1: rs(60000), 2: rs(0), 3: rs(0) };
const goals = [
  [1, 2, A.SBI, 'Emergency Fund (6 months)', rs(300000), '2027-12-31', 'shield', '#0D9488'],
  [2, 2, A.SBI, 'Goa Trip — New Year', rs(40000), '2026-12-28', 'palmtree', '#F59E0B'],
  [3, 2, A.SBI, 'MacBook Pro', rs(180000), '2027-09-30', 'laptop', '#6366F1'],
  [4, 3, null, 'Bike down payment', rs(50000), '2027-06-30', 'bike', '#0EA5E9'],
];
const goalTotal = (gid) => contributions.filter((c) => c.goalId === gid).reduce((s, c) => s + c.amount, goalOpening[gid] || 0n);

// ---------------------------------------------------------------- write SQL
const out = [];
const w = (s) => out.push(s);
const insert = (table, cols, rows) => {
  if (!rows.length) return;
  w(`INSERT INTO ${table} (${cols.join(', ')}) VALUES`);
  w(rows.map((r) => `  (${r.join(', ')})`).join(',\n') + ';\n');
};

w('-- =====================================================================');
w('--  Personal Finance Tracker — demo seed data');
w('--  GENERATED by database/tools/generate-seed.js — do not edit by hand.');
w('--  Period: 2026-06-01 → 2026-12-20 (six full months + current month)');
w('--');
w(`--  Demo user : demo@financetracker.test  /  ${DEMO_PASSWORD}`);
w(`--  Admin     : admin@financetracker.test /  ${ADMIN_PASSWORD}`);
w('--  These are local test credentials only. Change them for any real deployment.');
w('-- =====================================================================\n');
w('USE finance_tracker;');
w('SET FOREIGN_KEY_CHECKS = 0;');
for (const t of ['attachments', 'audit_log', 'notifications', 'loan_payments', 'loans', 'subscriptions', 'goal_contributions', 'savings_goals', 'budgets', 'transactions', 'recurring_rules', 'accounts', 'categories', 'password_resets', 'users']) w(`TRUNCATE TABLE ${t};`);
w('SET FOREIGN_KEY_CHECKS = 1;\n');

insert('users', ['id', 'name', 'email', 'password_hash', 'role', 'status', 'currency', 'theme', 'last_login_at', 'created_at'],
  users.map((u) => [u.id, q(u.name), q(u.email), q(hash(u.pw)), q(u.role), q(u.status), q('INR'), q(u.id === 2 ? 'dark' : 'system'), q(u.login), q(u.created)]));

insert('categories', ['id', 'user_id', 'name', 'type', 'icon', 'color', 'is_system'],
  [...categories.map(([id, name, type, icon, color]) => [id, 'NULL', q(name), q(type), q(icon), q(color), 1]),
    [CUSTOM_PET_CATEGORY, 2, q('Pet Care'), q('expense'), q('paw-print'), q('#D97706'), 0]]);

insert('accounts', ['id', 'user_id', 'name', 'type', 'institution', 'last4', 'opening_balance', 'credit_limit', 'is_savings', 'color', 'created_at'],
  accounts.map(([id, user, name, type, inst, last4, opening, limit, sav, color]) => [id, user, q(name), q(type), q(inst), q(last4), money(opening), limit === null ? 'NULL' : money(limit), sav, q(color), q(users[user - 1].created)]));

insert('recurring_rules', ['id', 'user_id', 'account_id', 'category_id', 'type', 'amount', 'description', 'frequency', 'start_date', 'next_run_date', 'last_run_at'],
  recurringRules.map(([id, user, acc, cat, type, amount, desc, freq, start, next]) => [id, user, acc, cat, q(type), money(amount), q(desc), q(freq), q(start), q(next), q('2026-12-20 06:00:00')]));

for (let i = 0; i < txns.length; i += 200) {
  insert('transactions', ['id', 'user_id', 'account_id', 'to_account_id', 'category_id', 'recurring_rule_id', 'type', 'amount', 'txn_date', 'description', 'notes', 'payment_method', 'created_at'],
    txns.slice(i, i + 200).map((t) => [t.id, t.user, t.account, t.to ?? 'NULL', t.category ?? 'NULL', t.rule ?? 'NULL', q(t.type), money(t.amount), q(t.date), q(t.desc), q(t.notes), q(t.method), q(`${t.date} 12:00:00`)]));
}

insert('budgets', ['id', 'user_id', 'category_id', 'period_month', 'amount', 'alert_threshold', 'alert_80_sent_at', 'alert_100_sent_at'],
  budgets.map((b) => [b.id, 2, b.categoryId ?? 'NULL', q(b.month), money(b.limit), 80, q(b.sent80), q(b.sent100)]));

insert('savings_goals', ['id', 'user_id', 'account_id', 'name', 'target_amount', 'target_date', 'icon', 'color', 'status', 'created_at'],
  goals.map(([id, user, acc, name, target, date, icon, color]) => [id, user, acc ?? 'NULL', q(name), money(target), q(date), q(icon), q(color), q('active'), q(id === 4 ? '2026-08-20 10:00:00' : '2026-05-28 10:30:00')]));

const contribRows = [
  [1, 2, 'NULL', money(goalOpening[1]), q('2026-05-28'), q('Existing emergency savings at sign-up')],
  ...contributions.map((c) => [c.goalId, 2, c.tid, money(c.amount), q(c.date), q(c.note)]),
  [4, 3, 'NULL', money(rs(12000)), q('2026-11-05'), q('First deposit')],
];
insert('goal_contributions', ['goal_id', 'user_id', 'transaction_id', 'amount', 'contributed_on', 'note'], contribRows);

insert('subscriptions', ['id', 'user_id', 'account_id', 'category_id', 'recurring_rule_id', 'name', 'amount', 'billing_cycle', 'next_billing_date', 'reminder_days_before', 'status', 'last_reminded_for'], [
  [1, 2, A.CARD, C['Subscriptions'], 5, q('Netflix Standard'), money(rs(649)), q('monthly'), q('2027-01-15'), 3, q('active'), q('2026-12-15')],
  [2, 2, A.CARD, C['Subscriptions'], 6, q('Spotify Premium'), money(rs(119)), q('monthly'), q('2027-01-20'), 3, q('active'), q('2026-12-20')],
  [3, 2, A.CARD, C['Subscriptions'], 8, q('iCloud+ 50 GB'), money(rs(75)), q('monthly'), q('2027-01-05'), 3, q('active'), q('2026-12-05')],
  [4, 2, A.UPI, C['Health'], 7, q('Cult.fit gym'), money(rs(1500)), q('monthly'), q('2027-01-01'), 5, q('active'), q('2027-01-01')],
  [5, 2, A.HDFC, C['Utilities'], 4, q('ACT Fibernet'), money(rs(999)), q('monthly'), q('2027-01-06'), 3, q('active'), q('2026-12-06')],
  [6, 2, A.CARD, C['Subscriptions'], 9, q('Amazon Prime'), money(rs(1499)), q('yearly'), q('2027-09-12'), 7, q('active'), q('2026-09-12')],
  [7, 2, A.CARD, C['Entertainment'], null, q('Disney+ Hotstar'), money(rs(299)), q('quarterly'), q('2027-02-01'), 3, q('paused'), 'NULL'],
].map((r) => r.map((v) => (v === null ? 'NULL' : v))));

insert('loans', ['id', 'user_id', 'account_id', 'recurring_rule_id', 'name', 'lender', 'loan_type', 'principal', 'annual_interest_rate', 'tenure_months', 'emi_amount', 'start_date', 'emi_day', 'status', 'last_reminded_for'], [
  [1, 2, A.HDFC, 3, q('Car loan — Hyundai Creta'), q('HDFC Bank'), q('car'), money(toPaise(LOAN.principal)), q(LOAN.rate), LOAN.tenure, money(toPaise(LOAN_EMI)), q(LOAN.start), 10, q('active'), q('2027-01-10')],
]);

insert('loan_payments', ['id', 'loan_id', 'user_id', 'transaction_id', 'payment_date', 'amount', 'principal_component', 'interest_component', 'balance_after'],
  loanPayments.map((lp) => [lp.id, 1, 2, lp.tid, q(lp.date), money(toPaise(lp.payment)), money(toPaise(lp.principal)), money(toPaise(lp.interest)), money(toPaise(lp.balance))]));

notifications.sort((a, b) => (a.created < b.created ? -1 : 1));
insert('notifications', ['user_id', 'type', 'severity', 'title', 'message', 'link', 'reference_type', 'reference_id', 'dedupe_key', 'is_read', 'read_at', 'created_at'],
  notifications.map((n) => [2, q(n.type), q(n.severity), q(n.title), q(n.message), q(n.link), q(n.refType), n.refId ?? 'NULL', q(n.key), n.read ? 1 : 0, n.read ? q(n.created) : 'NULL', q(n.created)]));

insert('audit_log', ['user_id', 'action', 'entity_type', 'entity_id', 'ip_address', 'user_agent', 'metadata', 'created_at'], [
  [2, q('auth.register'), q('user'), 2, q('127.0.0.1'), q('Seed script'), q('{"source":"seed"}'), q('2026-05-28 10:15:00')],
  [3, q('auth.register'), q('user'), 3, q('127.0.0.1'), q('Seed script'), q('{"source":"seed"}'), q('2026-08-14 12:30:00')],
  [1, q('admin.user.disable'), q('user'), 5, q('127.0.0.1'), q('Seed script'), q('{"reason":"Requested by user"}'), q('2026-09-02 11:00:00')],
  [2, q('auth.login'), q('user'), 2, q('127.0.0.1'), q('Seed script'), q('{"source":"seed"}'), q('2026-12-20 21:05:00')],
]);

w('-- Summary (for reference)');
w(`--   transactions: ${txns.length}, budgets: ${budgets.length}, notifications: ${notifications.length}`);
w(`--   car loan EMI: ${LOAN_EMI}, payments made: ${loanPayments.length}, outstanding: ${loanPayments.at(-1).balance}`);
for (const [id, , name] of accounts.filter((a) => a[1] === 2)) w(`--   ${name}: ${fromPaise(balance.get(id))}`);
for (const [gid, , , name, target] of goals.filter((g) => g[1] === 2)) w(`--   goal "${name}": ${fromPaise(goalTotal(gid))} / ${fromPaise(target)}`);

const target = path.join(root, 'database', 'seed.sql');
fs.writeFileSync(target, out.join('\n') + '\n');
console.log(`Wrote ${path.relative(root, target)} — ${txns.length} transactions, ${budgets.length} budgets, ${notifications.length} notifications`);
console.log(`Car loan EMI ${LOAN_EMI}; outstanding after ${loanPayments.length} payments: ${loanPayments.at(-1).balance}`);
