import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { percentOf, subtractMoney, compareMoney } from '../utils/money.js';
import { todayISO, diffDays } from '../utils/dates.js';
import { findOwned, getOwnedAccount } from '../services/ownership.service.js';
import { notify } from '../services/notification.service.js';

const GOAL_SQL = `
  SELECT g.*, a.name AS account_name,
         COALESCE((SELECT SUM(c.amount) FROM goal_contributions c WHERE c.goal_id = g.id), 0.00) AS saved,
         (SELECT COUNT(*) FROM goal_contributions c WHERE c.goal_id = g.id) AS contribution_count
    FROM savings_goals g LEFT JOIN accounts a ON a.id = g.account_id
   WHERE g.user_id = ?`;

function shape(g, today = todayISO()) {
  const remaining = subtractMoney(g.target_amount, g.saved);
  const daysLeft = g.target_date ? diffDays(today, g.target_date) : null;
  const monthsLeft = daysLeft !== null ? Math.max(1, Math.ceil(daysLeft / 30.44)) : null;
  const needPerMonth = monthsLeft && compareMoney(remaining, '0') > 0
    ? (Math.ceil((Number(remaining) / monthsLeft) * 100) / 100).toFixed(2) : null;
  return {
    ...g,
    percent: percentOf(g.saved, g.target_amount, 1),
    remaining: compareMoney(remaining, '0') > 0 ? remaining : '0.00',
    days_left: daysLeft,
    monthly_needed: needPerMonth,
    overdue: daysLeft !== null && daysLeft < 0 && g.status === 'active',
  };
}

export async function listGoals(req, res) {
  const rows = await query(`${GOAL_SQL} ORDER BY FIELD(g.status, 'active', 'completed', 'archived'), g.target_date IS NULL, g.target_date`, [req.user.id]);
  res.json({ success: true, data: rows.map((g) => shape(g)) });
}

export async function getGoal(req, res) {
  const [goal] = await query(`${GOAL_SQL} AND g.id = ?`, [req.user.id, req.params.id]);
  if (!goal) throw ApiError.notFound('Goal not found');
  const contributions = await query(
    `SELECT c.id, c.amount, c.contributed_on, c.note, c.transaction_id
       FROM goal_contributions c WHERE c.goal_id = ? AND c.user_id = ? ORDER BY c.contributed_on DESC, c.id DESC`,
    [goal.id, req.user.id]);
  res.json({ success: true, data: { ...shape(goal), contributions } });
}

export async function createGoal(req, res) {
  const v = req.valid;
  if (v.account_id) await getOwnedAccount(req.user.id, v.account_id);
  const result = await query(
    `INSERT INTO savings_goals (user_id, account_id, name, target_amount, target_date, icon, color)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, v.account_id ?? null, v.name, v.target_amount, v.target_date || null, v.icon || 'piggy-bank', v.color || '#14B8A6']);
  if (v.initial_amount && Number(v.initial_amount) > 0) {
    await query(
      'INSERT INTO goal_contributions (goal_id, user_id, amount, contributed_on, note) VALUES (?, ?, ?, ?, ?)',
      [result.insertId, req.user.id, v.initial_amount, todayISO(), 'Starting amount']);
  }
  await syncCompletion(req.user.id, result.insertId);
  res.status(201).json({ success: true, data: { id: result.insertId } });
}

export async function updateGoal(req, res) {
  const goal = await findOwned('savings_goals', req.params.id, req.user.id, 'Goal');
  const v = req.valid;
  if (v.account_id) await getOwnedAccount(req.user.id, v.account_id, { allowArchived: true });
  await query(
    `UPDATE savings_goals SET name = ?, target_amount = ?, target_date = ?, account_id = ?, icon = ?, color = ?,
            status = ?, completed_at = IF(? = 'completed', COALESCE(completed_at, NOW()), NULL)
      WHERE id = ? AND user_id = ?`,
    [v.name ?? goal.name, v.target_amount ?? goal.target_amount,
      v.target_date !== undefined ? (v.target_date || null) : goal.target_date,
      v.account_id !== undefined ? (v.account_id || null) : goal.account_id,
      v.icon ?? goal.icon, v.color ?? goal.color, v.status ?? goal.status, v.status ?? goal.status, goal.id, req.user.id]);
  if (!v.status) await syncCompletion(req.user.id, goal.id);
  res.json({ success: true, data: { id: goal.id } });
}

export async function deleteGoal(req, res) {
  const goal = await findOwned('savings_goals', req.params.id, req.user.id, 'Goal');
  // Contributions cascade; any linked transfer transactions are kept.
  await query('DELETE FROM savings_goals WHERE id = ? AND user_id = ?', [goal.id, req.user.id]);
  res.json({ success: true, data: { id: goal.id } });
}

/**
 * Add money to a goal. If from_account_id is given and the goal has its own
 * savings account, a real transfer transaction is recorded too, so account
 * balances stay correct.
 */
export async function addContribution(req, res) {
  const goal = await findOwned('savings_goals', req.params.id, req.user.id, 'Goal');
  if (goal.status === 'archived') throw ApiError.badRequest('Unarchive this goal before adding money');
  const { amount, contributed_on: date, note, from_account_id: fromId } = req.valid;
  const day = date || todayISO();

  const id = await withTransaction(async (conn) => {
    let txnId = null;
    if (fromId) {
      const from = await getOwnedAccount(req.user.id, fromId, { field: 'from_account_id' });
      if (!goal.account_id) throw ApiError.badRequest('Link this goal to a savings account first', { from_account_id: 'Goal has no linked account' });
      if (from.id === goal.account_id) throw ApiError.badRequest('Choose a different account', { from_account_id: 'Money is already in the goal account' });
      const [t] = await conn.execute(
        `INSERT INTO transactions (user_id, account_id, to_account_id, type, amount, txn_date, description, payment_method)
         VALUES (?, ?, ?, 'transfer', ?, ?, ?, 'transfer')`,
        [req.user.id, from.id, goal.account_id, amount, day, `Goal: ${goal.name}`.slice(0, 160)]);
      txnId = t.insertId;
    }
    const [c] = await conn.execute(
      'INSERT INTO goal_contributions (goal_id, user_id, transaction_id, amount, contributed_on, note) VALUES (?, ?, ?, ?, ?, ?)',
      [goal.id, req.user.id, txnId, amount, day, note || null]);
    return c.insertId;
  });
  const completed = await syncCompletion(req.user.id, goal.id);
  res.status(201).json({ success: true, data: { id, completed } });
}

export async function deleteContribution(req, res) {
  const goal = await findOwned('savings_goals', req.params.id, req.user.id, 'Goal');
  const [c] = await query('SELECT * FROM goal_contributions WHERE id = ? AND goal_id = ? AND user_id = ?', [req.params.cid, goal.id, req.user.id]);
  if (!c) throw ApiError.notFound('Contribution not found');
  await withTransaction(async (conn) => {
    await conn.execute('DELETE FROM goal_contributions WHERE id = ?', [c.id]);
    if (req.query.delete_transaction === 'true' && c.transaction_id) {
      await conn.execute('DELETE FROM transactions WHERE id = ? AND user_id = ?', [c.transaction_id, req.user.id]);
    }
  });
  await syncCompletion(req.user.id, goal.id);
  res.json({ success: true, data: { id: c.id } });
}

/** Mark a goal completed when saved >= target (and re-open it if it drops below). */
async function syncCompletion(userId, goalId) {
  const [g] = await query(`${GOAL_SQL} AND g.id = ?`, [userId, goalId]);
  if (!g || g.status === 'archived') return false;
  const reached = compareMoney(g.saved, g.target_amount) >= 0;
  if (reached && g.status === 'active') {
    await query("UPDATE savings_goals SET status = 'completed', completed_at = NOW() WHERE id = ?", [goalId]);
    await notify(userId, {
      type: 'goal', severity: 'success', title: `Goal reached: ${g.name}`,
      message: `You have saved ₹${g.saved} towards "${g.name}" — target met. Congratulations!`,
      link: '/goals', referenceType: 'goal', referenceId: goalId, dedupeKey: `goal:${goalId}:completed`,
    });
    return true;
  }
  if (!reached && g.status === 'completed') {
    await query("UPDATE savings_goals SET status = 'active', completed_at = NULL WHERE id = ?", [goalId]);
  }
  return false;
}
