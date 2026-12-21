import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sumMoney, subtractMoney, compareMoney } from '../utils/money.js';
import { todayISO, monthStart, addMonths } from '../utils/dates.js';
import { budgetsWithSpending, checkBudgetAlerts } from '../services/budget.service.js';
import { findOwned, getUsableCategory } from '../services/ownership.service.js';

const monthOf = (req) => (req.query.month ? `${req.query.month}-01` : monthStart(todayISO()));

export async function listBudgets(req, res) {
  const month = monthOf(req);
  const budgets = await budgetsWithSpending(req.user.id, month);
  const categoryBudgets = budgets.filter((b) => b.category_id);
  const overall = budgets.find((b) => !b.category_id) ?? null;
  // Unbudgeted spending: expense categories this month without a budget.
  const unbudgeted = await query(
    `SELECT c.id, c.name, c.icon, c.color, SUM(t.amount) AS spent
       FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.type = 'expense' AND t.txn_date >= ? AND t.txn_date < ?
        AND c.id NOT IN (SELECT category_id FROM budgets WHERE user_id = ? AND period_month = ? AND category_id IS NOT NULL)
      GROUP BY c.id, c.name, c.icon, c.color ORDER BY spent DESC`,
    [req.user.id, month, addMonths(month, 1), req.user.id, month]);

  res.json({
    success: true,
    data: {
      month,
      overall,
      budgets: categoryBudgets,
      unbudgeted,
      totals: {
        budgeted: sumMoney(categoryBudgets.map((b) => b.amount)),
        spent: sumMoney(categoryBudgets.map((b) => b.spent)),
      },
    },
  });
}

export async function createBudget(req, res) {
  const { category_id: categoryId, month, amount, alert_threshold: threshold } = req.valid;
  if (categoryId) await getUsableCategory(req.user.id, categoryId, 'expense');
  const period = `${month}-01`;
  const [dup] = await query(
    'SELECT id FROM budgets WHERE user_id = ? AND period_month = ? AND category_key = ?', [req.user.id, period, categoryId ?? 0]);
  if (dup) throw ApiError.conflict(categoryId ? 'This category already has a budget for that month' : 'An overall budget already exists for that month');
  const result = await query(
    'INSERT INTO budgets (user_id, category_id, period_month, amount, alert_threshold) VALUES (?, ?, ?, ?, ?)',
    [req.user.id, categoryId ?? null, period, amount, threshold ?? 80]);
  await checkBudgetAlerts(req.user.id, [period]);
  res.status(201).json({ success: true, data: { id: result.insertId } });
}

export async function updateBudget(req, res) {
  const budget = await findOwned('budgets', req.params.id, req.user.id, 'Budget');
  const { amount, alert_threshold: threshold } = req.valid;
  const newAmount = amount ?? budget.amount;
  const newThreshold = threshold ?? budget.alert_threshold;
  // A raised limit or threshold re-arms the alerts; the engine re-sets them if still crossed.
  const rearm = compareMoney(newAmount, budget.amount) !== 0 || newThreshold !== budget.alert_threshold;
  await query(
    `UPDATE budgets SET amount = ?, alert_threshold = ?
            ${rearm ? ', alert_80_sent_at = NULL, alert_100_sent_at = NULL' : ''}
      WHERE id = ? AND user_id = ?`, [newAmount, newThreshold, budget.id, req.user.id]);
  if (rearm) {
    await query(
      'UPDATE notifications SET dedupe_key = NULL WHERE user_id = ? AND dedupe_key IN (?, ?)',
      [req.user.id, `budget:${budget.id}:80`, `budget:${budget.id}:100`]);
  }
  await checkBudgetAlerts(req.user.id, [budget.period_month]);
  res.json({ success: true, data: { id: budget.id } });
}

export async function deleteBudget(req, res) {
  const budget = await findOwned('budgets', req.params.id, req.user.id, 'Budget');
  await query('DELETE FROM budgets WHERE id = ? AND user_id = ?', [budget.id, req.user.id]);
  res.json({ success: true, data: { id: budget.id } });
}

/** Copy every budget from one month to another, skipping ones that already exist. */
export async function copyBudgets(req, res) {
  const { from_month: from, to_month: to } = req.valid;
  if (from === to) throw ApiError.badRequest('Choose two different months');
  const result = await query(
    `INSERT IGNORE INTO budgets (user_id, category_id, period_month, amount, alert_threshold)
     SELECT user_id, category_id, ?, amount, alert_threshold FROM budgets WHERE user_id = ? AND period_month = ?`,
    [`${to}-01`, req.user.id, `${from}-01`]);
  await checkBudgetAlerts(req.user.id, [`${to}-01`]);
  res.json({ success: true, data: { copied: result.affectedRows } });
}

/**
 * Monthly planner: expected income, fixed commitments (scheduled expenses,
 * EMIs, subscriptions), what is budgeted, and what is left to plan.
 */
export async function getPlanner(req, res) {
  const month = monthOf(req);
  const userId = req.user.id;
  const [incomeRows, rules, loans, subs, budgets, [avg]] = await Promise.all([
    query(`SELECT r.description AS title, r.amount, r.frequency FROM recurring_rules r
            WHERE r.user_id = ? AND r.is_active = 1 AND r.type = 'income' AND r.frequency = 'monthly'`, [userId]),
    query(`SELECT r.id, r.description AS title, r.amount, c.name AS category_name FROM recurring_rules r
             LEFT JOIN categories c ON c.id = r.category_id
             LEFT JOIN loans l ON l.recurring_rule_id = r.id
             LEFT JOIN subscriptions s ON s.recurring_rule_id = r.id
            WHERE r.user_id = ? AND r.is_active = 1 AND r.type = 'expense' AND r.frequency = 'monthly'
              AND l.id IS NULL AND s.id IS NULL`, [userId]),
    query("SELECT name AS title, emi_amount AS amount FROM loans WHERE user_id = ? AND status = 'active'", [userId]),
    query(`SELECT name AS title, amount, billing_cycle FROM subscriptions WHERE user_id = ? AND status = 'active'`, [userId]),
    budgetsWithSpending(userId, month),
    query(`SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0) / 3 AS income,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0) / 3 AS expense
             FROM transactions WHERE user_id = ? AND txn_date >= ? AND txn_date < ?`,
      [userId, addMonths(month, -3), month]),
  ]);

  // Monthly equivalent of each subscription, rounded to the paisa.
  const perMonth = { weekly: 52 / 12, monthly: 1, quarterly: 1 / 3, yearly: 1 / 12 };
  const subMonthly = subs.map((s) => ({ ...s, monthly: (Math.round(Number(s.amount) * perMonth[s.billing_cycle] * 100) / 100).toFixed(2) }));

  const scheduledIncome = sumMoney(incomeRows.map((r) => r.amount));
  const target = req.user.monthly_income_target;
  const expectedIncome = target && Number(target) > 0 ? target
    : Number(scheduledIncome) > 0 ? scheduledIncome : (Math.round(Number(avg.income) * 100) / 100).toFixed(2);
  const fixed = sumMoney([...rules.map((r) => r.amount), ...loans.map((l) => l.amount), ...subMonthly.map((s) => s.monthly)]);
  const categoryBudgets = budgets.filter((b) => b.category_id);
  const budgeted = sumMoney(categoryBudgets.map((b) => b.amount));

  res.json({
    success: true,
    data: {
      month,
      expected_income: expectedIncome,
      income_source: target && Number(target) > 0 ? 'profile target' : Number(scheduledIncome) > 0 ? 'scheduled income' : '3-month average',
      average_expense: (Math.round(Number(avg.expense) * 100) / 100).toFixed(2),
      fixed_commitments: { total: fixed, rules, loans, subscriptions: subMonthly },
      budgeted,
      overall_budget: budgets.find((b) => !b.category_id)?.amount ?? null,
      unallocated: subtractMoney(subtractMoney(expectedIncome, fixed), budgeted),
    },
  });
}
