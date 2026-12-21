import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sumMoney } from '../utils/money.js';
import { todayISO } from '../utils/dates.js';
import { findOwned, getOwnedAccount } from '../services/ownership.service.js';

const BALANCE_SQL = `
  SELECT a.id, a.name, a.type, a.institution, a.last4, a.opening_balance, a.credit_limit,
         a.is_savings, a.color, a.is_archived, a.created_at,
         v.current_balance,
         (SELECT COUNT(*) FROM transactions t WHERE t.user_id = a.user_id AND (t.account_id = a.id OR t.to_account_id = a.id)) AS txn_count
    FROM accounts a
    JOIN v_account_balances v ON v.account_id = a.id
   WHERE a.user_id = ?`;

function shape(a) {
  return { ...a, is_savings: !!a.is_savings, is_archived: !!a.is_archived };
}

export async function listAccounts(req, res) {
  const includeArchived = req.query.archived === 'true';
  const rows = await query(`${BALANCE_SQL} ${includeArchived ? '' : 'AND a.is_archived = 0'} ORDER BY a.is_archived, a.created_at, a.id`, [req.user.id]);
  const active = rows.filter((r) => !r.is_archived);
  const assets = active.filter((r) => r.type !== 'card');
  const cards = active.filter((r) => r.type === 'card');
  res.json({
    success: true,
    data: {
      accounts: rows.map(shape),
      totals: {
        net_worth: sumMoney(active.map((r) => r.current_balance)),
        assets: sumMoney(assets.map((r) => r.current_balance)),
        card_balance: sumMoney(cards.map((r) => r.current_balance)),
        savings: sumMoney(active.filter((r) => r.is_savings).map((r) => r.current_balance)),
      },
    },
  });
}

export async function getAccount(req, res) {
  const [row] = await query(`${BALANCE_SQL} AND a.id = ?`, [req.user.id, req.params.id]);
  if (!row) throw ApiError.notFound('Account not found');
  res.json({ success: true, data: shape(row) });
}

export async function createAccount(req, res) {
  const v = req.valid;
  const result = await query(
    `INSERT INTO accounts (user_id, name, type, institution, last4, opening_balance, credit_limit, is_savings, color)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, v.name, v.type, v.institution || null, v.last4 || null, v.opening_balance ?? '0.00',
      v.type === 'card' ? (v.credit_limit || null) : null, v.is_savings ? 1 : 0, v.color || '#0EA5E9']);
  const [row] = await query(`${BALANCE_SQL} AND a.id = ?`, [req.user.id, result.insertId]);
  res.status(201).json({ success: true, data: shape(row) });
}

export async function updateAccount(req, res) {
  const acc = await findOwned('accounts', req.params.id, req.user.id, 'Account');
  const v = req.valid;
  const type = v.type ?? acc.type;
  await query(
    `UPDATE accounts SET name = ?, type = ?, institution = ?, last4 = ?, opening_balance = ?, credit_limit = ?,
            is_savings = ?, color = ?, is_archived = ?
      WHERE id = ? AND user_id = ?`,
    [v.name ?? acc.name, type, v.institution !== undefined ? (v.institution || null) : acc.institution,
      v.last4 !== undefined ? (v.last4 || null) : acc.last4, v.opening_balance ?? acc.opening_balance,
      type === 'card' ? (v.credit_limit !== undefined ? (v.credit_limit || null) : acc.credit_limit) : null,
      v.is_savings !== undefined ? (v.is_savings ? 1 : 0) : acc.is_savings, v.color ?? acc.color,
      v.is_archived !== undefined ? (v.is_archived ? 1 : 0) : acc.is_archived, acc.id, req.user.id]);
  const [row] = await query(`${BALANCE_SQL} AND a.id = ?`, [req.user.id, acc.id]);
  res.json({ success: true, data: shape(row) });
}

export async function deleteAccount(req, res) {
  const acc = await findOwned('accounts', req.params.id, req.user.id, 'Account');
  const [{ n }] = await query(
    'SELECT COUNT(*) AS n FROM transactions WHERE user_id = ? AND (account_id = ? OR to_account_id = ?)', [req.user.id, acc.id, acc.id]);
  if (n > 0) {
    throw ApiError.conflict(`This account has ${n} transaction${n === 1 ? '' : 's'}. Archive it instead to keep your history.`);
  }
  await query('DELETE FROM accounts WHERE id = ? AND user_id = ?', [acc.id, req.user.id]);
  res.json({ success: true, data: { id: acc.id } });
}

/** Move money between two of the user's accounts (recorded as a transfer). */
export async function transfer(req, res) {
  const { from_account_id: from, to_account_id: to, amount, txn_date: date, description, notes } = req.valid;
  if (from === to) throw ApiError.badRequest('Choose two different accounts', { to_account_id: 'Choose a different account' });
  const src = await getOwnedAccount(req.user.id, from, { field: 'from_account_id' });
  const dst = await getOwnedAccount(req.user.id, to, { field: 'to_account_id' });
  const result = await query(
    `INSERT INTO transactions (user_id, account_id, to_account_id, type, amount, txn_date, description, notes, payment_method)
     VALUES (?, ?, ?, 'transfer', ?, ?, ?, ?, 'transfer')`,
    [req.user.id, src.id, dst.id, amount, date || todayISO(), description || `Transfer: ${src.name} → ${dst.name}`, notes || null]);
  res.status(201).json({ success: true, data: { id: result.insertId } });
}
