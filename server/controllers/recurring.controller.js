import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { todayISO, addDays } from '../utils/dates.js';
import { findOwned, getOwnedAccount, getUsableCategory } from '../services/ownership.service.js';
import { runScheduledJobs } from '../services/scheduler.service.js';
import { upcomingPayments } from '../services/upcoming.service.js';

export async function listRules(req, res) {
  const rows = await query(
    `SELECT r.*, a.name AS account_name, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
            l.id AS loan_id, l.name AS loan_name, s.id AS subscription_id, s.name AS subscription_name,
            (SELECT COUNT(*) FROM transactions t WHERE t.recurring_rule_id = r.id) AS posted_count
       FROM recurring_rules r
       JOIN accounts a ON a.id = r.account_id
       LEFT JOIN categories c ON c.id = r.category_id
       LEFT JOIN loans l ON l.recurring_rule_id = r.id
       LEFT JOIN subscriptions s ON s.recurring_rule_id = r.id
      WHERE r.user_id = ? ORDER BY r.is_active DESC, r.next_run_date`, [req.user.id]);
  res.json({
    success: true,
    data: rows.map((r) => ({
      ...r, is_active: !!r.is_active, auto_post: !!r.auto_post,
      managed_by: r.loan_id ? 'loan' : r.subscription_id ? 'subscription' : null,
    })),
  });
}

export async function upcoming(req, res) {
  const today = todayISO();
  const days = Math.min(Number(req.query.days) || 30, 90);
  res.json({ success: true, data: await upcomingPayments(req.user.id, today, addDays(today, days)) });
}

async function assertNotManaged(userId, ruleId) {
  const [[loan], [sub]] = await Promise.all([
    query('SELECT id FROM loans WHERE recurring_rule_id = ? AND user_id = ?', [ruleId, userId]),
    query('SELECT id FROM subscriptions WHERE recurring_rule_id = ? AND user_id = ?', [ruleId, userId]),
  ]);
  if (loan) throw ApiError.badRequest('This schedule belongs to a loan. Change it from the Loans page.');
  if (sub) throw ApiError.badRequest('This schedule belongs to a subscription. Change it from the subscription.');
}

export async function createRule(req, res) {
  const v = req.valid;
  await getOwnedAccount(req.user.id, v.account_id);
  await getUsableCategory(req.user.id, v.category_id, v.type);
  if (v.end_date && v.end_date < v.start_date) throw ApiError.badRequest('End date must be after the start date', { end_date: 'Must be after the start date' });
  const result = await query(
    `INSERT INTO recurring_rules (user_id, account_id, category_id, type, amount, description, frequency, interval_count, start_date, end_date, next_run_date, auto_post)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, v.account_id, v.category_id, v.type, v.amount, v.description, v.frequency, v.interval_count ?? 1,
      v.start_date, v.end_date || null, v.start_date, v.auto_post === false ? 0 : 1]);
  // Post anything already due (e.g. a start date of today).
  await runScheduledJobs({ userId: req.user.id });
  res.status(201).json({ success: true, data: { id: result.insertId } });
}

export async function updateRule(req, res) {
  const rule = await findOwned('recurring_rules', req.params.id, req.user.id, 'Schedule');
  await assertNotManaged(req.user.id, rule.id);
  const v = { ...rule, ...Object.fromEntries(Object.entries(req.valid).filter(([, val]) => val !== undefined)) };
  await getOwnedAccount(req.user.id, v.account_id);
  await getUsableCategory(req.user.id, v.category_id, v.type);
  if (v.end_date && v.end_date < v.start_date) throw ApiError.badRequest('End date must be after the start date', { end_date: 'Must be after the start date' });
  await query(
    `UPDATE recurring_rules SET account_id = ?, category_id = ?, type = ?, amount = ?, description = ?, frequency = ?, interval_count = ?,
            end_date = ?, next_run_date = ?, auto_post = ?, is_active = ? WHERE id = ? AND user_id = ?`,
    [v.account_id, v.category_id, v.type, v.amount, v.description, v.frequency, v.interval_count, v.end_date || null,
      req.valid.next_run_date || rule.next_run_date, v.auto_post ? 1 : 0, v.is_active ? 1 : 0, rule.id, req.user.id]);
  await runScheduledJobs({ userId: req.user.id });
  res.json({ success: true, data: { id: rule.id } });
}

export async function deleteRule(req, res) {
  const rule = await findOwned('recurring_rules', req.params.id, req.user.id, 'Schedule');
  await assertNotManaged(req.user.id, rule.id);
  // Posted transactions are kept (recurring_rule_id becomes NULL).
  await query('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?', [rule.id, req.user.id]);
  res.json({ success: true, data: { id: rule.id } });
}

export async function runNow(req, res) {
  const result = await runScheduledJobs({ userId: req.user.id });
  res.json({ success: true, data: { posted: result.posted ?? 0 } });
}
