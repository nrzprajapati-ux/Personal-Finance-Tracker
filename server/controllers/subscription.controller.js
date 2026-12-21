import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sumMoney } from '../utils/money.js';
import { todayISO, diffDays } from '../utils/dates.js';
import { findOwned, getOwnedAccount, getUsableCategory, systemCategoryId } from '../services/ownership.service.js';

// Billing cycle -> recurring rule schedule
const CYCLE = {
  weekly: ['weekly', 1], monthly: ['monthly', 1], quarterly: ['monthly', 3], yearly: ['yearly', 1],
};
const PER_MONTH = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };
const toMonthly = (amount, cycle) => (Math.round(Number(amount) * PER_MONTH[cycle] * 100) / 100).toFixed(2);

export async function listSubscriptions(req, res) {
  const rows = await query(
    `SELECT s.*, a.name AS account_name, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
            r.is_active AS rule_active, r.auto_post
       FROM subscriptions s
       LEFT JOIN accounts a ON a.id = s.account_id
       LEFT JOIN categories c ON c.id = s.category_id
       LEFT JOIN recurring_rules r ON r.id = s.recurring_rule_id
      WHERE s.user_id = ? ORDER BY FIELD(s.status, 'active', 'paused', 'cancelled'), s.next_billing_date`, [req.user.id]);
  const today = todayISO();
  const data = rows.map((s) => ({
    ...s,
    auto_post: !!(s.recurring_rule_id && s.rule_active && s.auto_post),
    monthly_cost: toMonthly(s.amount, s.billing_cycle),
    days_until: diffDays(today, s.next_billing_date),
  }));
  const active = data.filter((s) => s.status === 'active');
  res.json({
    success: true,
    data: {
      subscriptions: data,
      totals: {
        monthly: sumMoney(active.map((s) => s.monthly_cost)),
        yearly: (Math.round(active.reduce((t, s) => t + Number(s.monthly_cost), 0) * 12 * 100) / 100).toFixed(2),
        active: active.length,
      },
    },
  });
}

async function checkRefs(userId, v) {
  if (v.account_id) await getOwnedAccount(userId, v.account_id);
  if (v.category_id) await getUsableCategory(userId, v.category_id, 'expense');
  if (v.auto_post && !v.account_id) throw ApiError.badRequest('Choose the account it is charged to', { account_id: 'Required to record payments automatically' });
}

async function upsertRule(conn, userId, sub) {
  const [frequency, interval] = CYCLE[sub.billing_cycle];
  const categoryId = sub.category_id ?? await systemCategoryId('Subscriptions', 'expense');
  const active = sub.status === 'active' ? 1 : 0;
  if (sub.recurring_rule_id) {
    await conn.execute(
      `UPDATE recurring_rules SET account_id = ?, category_id = ?, amount = ?, description = ?, frequency = ?, interval_count = ?,
              next_run_date = ?, start_date = LEAST(start_date, ?), is_active = ?, auto_post = 1 WHERE id = ? AND user_id = ?`,
      [sub.account_id, categoryId, sub.amount, sub.name, frequency, interval, sub.next_billing_date, sub.next_billing_date, active,
        sub.recurring_rule_id, userId]);
    return sub.recurring_rule_id;
  }
  const [r] = await conn.execute(
    `INSERT INTO recurring_rules (user_id, account_id, category_id, type, amount, description, frequency, interval_count, start_date, next_run_date, auto_post, is_active)
     VALUES (?, ?, ?, 'expense', ?, ?, ?, ?, ?, ?, 1, ?)`,
    [userId, sub.account_id, categoryId, sub.amount, sub.name, frequency, interval, sub.next_billing_date, sub.next_billing_date, active]);
  return r.insertId;
}

export async function createSubscription(req, res) {
  const v = req.valid;
  await checkRefs(req.user.id, v);
  const id = await withTransaction(async (conn) => {
    const [r] = await conn.execute(
      `INSERT INTO subscriptions (user_id, account_id, category_id, name, amount, billing_cycle, next_billing_date, reminder_days_before)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, v.account_id ?? null, v.category_id ?? null, v.name, v.amount, v.billing_cycle, v.next_billing_date, v.reminder_days_before ?? 3]);
    if (v.auto_post) {
      const ruleId = await upsertRule(conn, req.user.id, { ...v, status: 'active', recurring_rule_id: null });
      await conn.execute('UPDATE subscriptions SET recurring_rule_id = ? WHERE id = ?', [ruleId, r.insertId]);
    }
    return r.insertId;
  });
  res.status(201).json({ success: true, data: { id } });
}

export async function updateSubscription(req, res) {
  const sub = await findOwned('subscriptions', req.params.id, req.user.id, 'Subscription');
  const v = req.valid;
  const next = {
    ...sub,
    ...Object.fromEntries(Object.entries(v).filter(([, val]) => val !== undefined)),
  };
  if (v.account_id === null) next.account_id = null;
  const autoPost = v.auto_post ?? !!sub.recurring_rule_id;
  await checkRefs(req.user.id, { ...next, auto_post: autoPost });

  await withTransaction(async (conn) => {
    if (next.next_billing_date !== sub.next_billing_date) next.last_reminded_for = null;
    await conn.execute(
      `UPDATE subscriptions SET account_id = ?, category_id = ?, name = ?, amount = ?, billing_cycle = ?, next_billing_date = ?,
              reminder_days_before = ?, status = ?, last_reminded_for = ? WHERE id = ? AND user_id = ?`,
      [next.account_id, next.category_id, next.name, next.amount, next.billing_cycle, next.next_billing_date,
        next.reminder_days_before, next.status, next.last_reminded_for, sub.id, req.user.id]);
    if (autoPost) {
      const ruleId = await upsertRule(conn, req.user.id, next);
      if (!sub.recurring_rule_id) await conn.execute('UPDATE subscriptions SET recurring_rule_id = ? WHERE id = ?', [ruleId, sub.id]);
    } else if (sub.recurring_rule_id) {
      await conn.execute('UPDATE subscriptions SET recurring_rule_id = NULL WHERE id = ?', [sub.id]);
      await conn.execute('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?', [sub.recurring_rule_id, req.user.id]);
    }
  });
  res.json({ success: true, data: { id: sub.id } });
}

export async function deleteSubscription(req, res) {
  const sub = await findOwned('subscriptions', req.params.id, req.user.id, 'Subscription');
  await withTransaction(async (conn) => {
    await conn.execute('DELETE FROM subscriptions WHERE id = ? AND user_id = ?', [sub.id, req.user.id]);
    if (sub.recurring_rule_id) await conn.execute('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?', [sub.recurring_rule_id, req.user.id]);
  });
  res.json({ success: true, data: { id: sub.id } });
}
