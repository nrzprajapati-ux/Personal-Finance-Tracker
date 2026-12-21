import fs from 'node:fs/promises';
import path from 'node:path';
import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { pageParams } from '../validators/common.js';
import { getOwnedAccount, getUsableCategory, findOwned } from '../services/ownership.service.js';
import { checkBudgetAlerts } from '../services/budget.service.js';
import { UPLOAD_DIR } from '../middleware/upload.js';

const SELECT = `
  SELECT t.id, t.type, t.amount, t.txn_date, t.description, t.notes, t.payment_method,
         t.account_id, a.name AS account_name, t.to_account_id, ta.name AS to_account_name,
         t.category_id, c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
         t.recurring_rule_id, t.created_at, t.updated_at,
         (SELECT COUNT(*) FROM attachments x WHERE x.transaction_id = t.id) AS attachment_count
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
    LEFT JOIN accounts ta ON ta.id = t.to_account_id
    LEFT JOIN categories c ON c.id = t.category_id`;

const SORTS = {
  date_desc: 't.txn_date DESC, t.id DESC',
  date_asc: 't.txn_date ASC, t.id ASC',
  amount_desc: 't.amount DESC, t.id DESC',
  amount_asc: 't.amount ASC, t.id ASC',
};

/** Builds a WHERE clause from validated filters. Always scoped to the user. */
export function buildFilters(userId, q) {
  const where = ['t.user_id = ?'];
  const params = [userId];
  if (q.type) { where.push('t.type = ?'); params.push(q.type); }
  if (q.account_id) { where.push('(t.account_id = ? OR t.to_account_id = ?)'); params.push(q.account_id, q.account_id); }
  if (q.category_id === 'none') where.push('t.category_id IS NULL AND t.type <> \'transfer\'');
  else if (q.category_id) { where.push('t.category_id = ?'); params.push(q.category_id); }
  if (q.from) { where.push('t.txn_date >= ?'); params.push(q.from); }
  if (q.to) { where.push('t.txn_date <= ?'); params.push(q.to); }
  if (q.min) { where.push('t.amount >= ?'); params.push(q.min); }
  if (q.max) { where.push('t.amount <= ?'); params.push(q.max); }
  if (q.q) {
    const like = `%${q.q.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where.push('(t.description LIKE ? OR t.notes LIKE ? OR c.name LIKE ?)');
    params.push(like, like, like);
  }
  return { where: where.join(' AND '), params };
}

export async function listTransactions(req, res) {
  const { page, limit, offset } = pageParams(req, 20);
  const { where, params } = buildFilters(req.user.id, req.query);
  const order = SORTS[req.query.sort] ?? SORTS.date_desc;

  const [rows, [totals]] = await Promise.all([
    // LIMIT/OFFSET are validated integers; inlined because prepared LIMIT ? is unreliable across MySQL versions.
    query(`${SELECT} WHERE ${where} ORDER BY ${order} LIMIT ${Number(limit)} OFFSET ${Number(offset)}`, params),
    query(
      `SELECT COUNT(*) AS total,
              COALESCE(SUM(CASE WHEN t.type = 'income' THEN t.amount END), 0.00) AS income,
              COALESCE(SUM(CASE WHEN t.type = 'expense' THEN t.amount END), 0.00) AS expense
         FROM transactions t LEFT JOIN categories c ON c.id = t.category_id WHERE ${where}`, params),
  ]);

  res.json({
    success: true,
    data: rows,
    meta: {
      page, limit, total: totals.total, pages: Math.max(1, Math.ceil(totals.total / limit)),
      totals: { income: totals.income, expense: totals.expense },
    },
  });
}

export async function getTransaction(req, res) {
  const [row] = await query(`${SELECT} WHERE t.id = ? AND t.user_id = ?`, [req.params.id, req.user.id]);
  if (!row) throw ApiError.notFound('Transaction not found');
  const attachments = await query(
    'SELECT id, original_name, mime_type, size_bytes, created_at FROM attachments WHERE transaction_id = ? AND user_id = ?',
    [row.id, req.user.id]);
  res.json({ success: true, data: { ...row, attachments } });
}

async function validateRefs(userId, v) {
  await getOwnedAccount(userId, v.account_id);
  if (v.type === 'transfer') {
    if (!v.to_account_id) throw ApiError.badRequest('Choose the destination account', { to_account_id: 'Choose the destination account' });
    if (v.to_account_id === v.account_id) throw ApiError.badRequest('Choose two different accounts', { to_account_id: 'Choose a different account' });
    await getOwnedAccount(userId, v.to_account_id, { field: 'to_account_id' });
    return { categoryId: null, toAccountId: v.to_account_id };
  }
  if (!v.category_id) throw ApiError.badRequest('Choose a category', { category_id: 'Choose a category' });
  await getUsableCategory(userId, v.category_id, v.type);
  return { categoryId: v.category_id, toAccountId: null };
}

export async function createTransaction(req, res) {
  const v = req.valid;
  const { categoryId, toAccountId } = await validateRefs(req.user.id, v);
  const result = await query(
    `INSERT INTO transactions (user_id, account_id, to_account_id, category_id, type, amount, txn_date, description, notes, payment_method)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [req.user.id, v.account_id, toAccountId, categoryId, v.type, v.amount, v.txn_date, v.description, v.notes || null, v.payment_method || null]);
  if (v.type === 'expense') await checkBudgetAlerts(req.user.id, [v.txn_date]);
  const [row] = await query(`${SELECT} WHERE t.id = ?`, [result.insertId]);
  res.status(201).json({ success: true, data: row });
}

export async function updateTransaction(req, res) {
  const existing = await findOwned('transactions', req.params.id, req.user.id, 'Transaction');
  const v = { ...existing, ...Object.fromEntries(Object.entries(req.valid).filter(([, val]) => val !== undefined)) };
  const { categoryId, toAccountId } = await validateRefs(req.user.id, v);
  await query(
    `UPDATE transactions SET account_id = ?, to_account_id = ?, category_id = ?, type = ?, amount = ?, txn_date = ?,
            description = ?, notes = ?, payment_method = ?
      WHERE id = ? AND user_id = ?`,
    [v.account_id, toAccountId, categoryId, v.type, v.amount, v.txn_date, v.description, v.notes || null, v.payment_method || null,
      existing.id, req.user.id]);
  if (existing.type === 'expense' || v.type === 'expense') await checkBudgetAlerts(req.user.id, [existing.txn_date, v.txn_date]);
  const [row] = await query(`${SELECT} WHERE t.id = ?`, [existing.id]);
  res.json({ success: true, data: row });
}

export async function deleteTransaction(req, res) {
  const existing = await findOwned('transactions', req.params.id, req.user.id, 'Transaction');
  const files = await query('SELECT stored_name FROM attachments WHERE transaction_id = ? AND user_id = ?', [existing.id, req.user.id]);
  await query('DELETE FROM transactions WHERE id = ? AND user_id = ?', [existing.id, req.user.id]);
  await Promise.all(files.map((f) => fs.unlink(path.join(UPLOAD_DIR, f.stored_name)).catch(() => {})));
  if (existing.type === 'expense') await checkBudgetAlerts(req.user.id, [existing.txn_date]);
  res.json({ success: true, data: { id: existing.id } });
}

// ------------------------------------------------------------- attachments

export async function uploadAttachment(req, res) {
  const txn = await findOwned('transactions', req.params.id, req.user.id, 'Transaction').catch(async (err) => {
    if (req.file) await fs.unlink(req.file.path).catch(() => {});
    throw err;
  });
  if (!req.file) throw ApiError.badRequest('Choose a file to upload');
  const result = await query(
    `INSERT INTO attachments (user_id, transaction_id, original_name, stored_name, mime_type, size_bytes)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [req.user.id, txn.id, req.file.originalname.slice(0, 255), req.file.filename, req.file.mimetype, req.file.size]);
  res.status(201).json({
    success: true,
    data: { id: result.insertId, original_name: req.file.originalname, mime_type: req.file.mimetype, size_bytes: req.file.size },
  });
}

export async function downloadAttachment(req, res) {
  const file = await findOwned('attachments', req.params.id, req.user.id, 'Attachment');
  res.setHeader('Content-Type', file.mime_type);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(file.original_name)}"`);
  res.sendFile(path.join(UPLOAD_DIR, file.stored_name), (err) => {
    if (err && !res.headersSent) res.status(404).json({ success: false, error: { message: 'File is missing on the server' } });
  });
}

export async function deleteAttachment(req, res) {
  const file = await findOwned('attachments', req.params.id, req.user.id, 'Attachment');
  await query('DELETE FROM attachments WHERE id = ? AND user_id = ?', [file.id, req.user.id]);
  await fs.unlink(path.join(UPLOAD_DIR, file.stored_name)).catch(() => {});
  res.json({ success: true, data: { id: file.id } });
}
