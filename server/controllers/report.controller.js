import { query } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sumMoney, subtractMoney, percentOf } from '../utils/money.js';
import { todayISO, monthStart, monthEnd, diffDays } from '../utils/dates.js';
import { buildFilters } from './transaction.controller.js';

function range(req) {
  const today = todayISO();
  const from = req.query.from || monthStart(today);
  const to = req.query.to || monthEnd(today);
  if (from > to) throw ApiError.badRequest('The start date must be on or before the end date');
  if (diffDays(from, to) > 366 * 5) throw ApiError.badRequest('Choose a range of five years or less');
  return { from, to };
}

export async function summary(req, res) {
  const { from, to } = range(req);
  const userId = req.user.id;
  const span = diffDays(from, to);
  const bucket = span <= 62 ? "DATE_FORMAT(txn_date, '%Y-%m-%d')" : "DATE_FORMAT(txn_date, '%Y-%m-01')";

  const [[totals], byCategory, series, byAccount, topExpenses] = await Promise.all([
    query(`SELECT COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0.00) AS income,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0.00) AS expense,
                  COALESCE(SUM(CASE WHEN type = 'transfer' THEN amount END), 0.00) AS transfers,
                  COUNT(*) AS count,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN 1 END), 0) AS expense_count
             FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ?`, [userId, from, to]),
    query(`SELECT t.type, c.id, COALESCE(c.name, 'Uncategorised') AS name, COALESCE(c.color, '#94A3B8') AS color, c.icon,
                  SUM(t.amount) AS total, COUNT(*) AS count, MAX(t.amount) AS largest
             FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
            WHERE t.user_id = ? AND t.type IN ('income','expense') AND t.txn_date BETWEEN ? AND ?
            GROUP BY t.type, c.id, c.name, c.color, c.icon ORDER BY total DESC`, [userId, from, to]),
    query(`SELECT ${bucket} AS period,
                  COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0.00) AS income,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0.00) AS expense
             FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ?
            GROUP BY period ORDER BY period`, [userId, from, to]),
    query(`SELECT a.id, a.name, a.type,
                  COALESCE(SUM(CASE WHEN t.type = 'income' AND t.account_id = a.id THEN t.amount END), 0.00)
                + COALESCE(SUM(CASE WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount END), 0.00) AS money_in,
                  COALESCE(SUM(CASE WHEN t.type = 'expense' AND t.account_id = a.id THEN t.amount END), 0.00)
                + COALESCE(SUM(CASE WHEN t.type = 'transfer' AND t.account_id = a.id THEN t.amount END), 0.00) AS money_out
             FROM accounts a
             JOIN transactions t ON t.user_id = a.user_id AND (t.account_id = a.id OR t.to_account_id = a.id)
                                AND t.txn_date BETWEEN ? AND ?
            WHERE a.user_id = ? GROUP BY a.id, a.name, a.type ORDER BY money_out DESC`, [from, to, userId]),
    query(`SELECT t.id, t.amount, t.txn_date, t.description, c.name AS category_name, c.color AS category_color, a.name AS account_name
             FROM transactions t LEFT JOIN categories c ON c.id = t.category_id JOIN accounts a ON a.id = t.account_id
            WHERE t.user_id = ? AND t.type = 'expense' AND t.txn_date BETWEEN ? AND ?
            ORDER BY t.amount DESC, t.txn_date DESC LIMIT 10`, [userId, from, to]),
  ]);

  const net = subtractMoney(totals.income, totals.expense);
  const days = span + 1;
  const expenseCats = byCategory.filter((c) => c.type === 'expense');
  const incomeCats = byCategory.filter((c) => c.type === 'income');

  res.json({
    success: true,
    data: {
      range: { from, to, days, granularity: span <= 62 ? 'day' : 'month' },
      totals: {
        ...totals,
        net,
        savings_rate: Number(totals.income) > 0 ? percentOf(net, totals.income, 1) : null,
        avg_daily_expense: (Math.round((Number(totals.expense) / days) * 100) / 100).toFixed(2),
      },
      expense_by_category: expenseCats.map((c) => ({ ...c, percent: percentOf(c.total, totals.expense, 1) })),
      income_by_category: incomeCats.map((c) => ({ ...c, percent: percentOf(c.total, totals.income, 1) })),
      series,
      by_account: byAccount.map((a) => ({ ...a, net: subtractMoney(a.money_in, a.money_out) })),
      top_expenses: topExpenses,
    },
  });
}

const REPORT_SELECT = `
  SELECT t.txn_date, t.type, t.description, COALESCE(c.name, '') AS category, a.name AS account,
         COALESCE(ta.name, '') AS to_account, t.amount, COALESCE(t.payment_method, '') AS payment_method, COALESCE(t.notes, '') AS notes
    FROM transactions t JOIN accounts a ON a.id = t.account_id
    LEFT JOIN accounts ta ON ta.id = t.to_account_id LEFT JOIN categories c ON c.id = t.category_id`;

async function reportRows(req) {
  const { from, to } = range(req);
  const { where, params } = buildFilters(req.user.id, { ...req.query, from, to });
  const rows = await query(`${REPORT_SELECT} WHERE ${where} ORDER BY t.txn_date, t.id LIMIT 20000`, params);
  return { rows, from, to };
}

export async function transactionsForReport(req, res) {
  const { rows, from, to } = await reportRows(req);
  res.json({ success: true, data: rows, meta: { from, to, count: rows.length, total_income: sumMoney(rows.filter((r) => r.type === 'income').map((r) => r.amount)), total_expense: sumMoney(rows.filter((r) => r.type === 'expense').map((r) => r.amount)) } });
}

/** CSV-escape a cell, and neutralise spreadsheet formula injection (=, +, -, @ at the start). */
function csvCell(value, { isText = true } = {}) {
  let s = value === null || value === undefined ? '' : String(value);
  if (isText && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportCsv(req, res) {
  const { rows, from, to } = await reportRows(req);
  const header = ['Date', 'Type', 'Description', 'Category', 'Account', 'To account', 'Amount', 'Payment method', 'Notes'];
  const lines = [header.join(',')];
  for (const r of rows) {
    lines.push([
      csvCell(r.txn_date, { isText: false }), csvCell(r.type), csvCell(r.description), csvCell(r.category), csvCell(r.account),
      csvCell(r.to_account), csvCell(r.amount, { isText: false }), csvCell(r.payment_method), csvCell(r.notes),
    ].join(','));
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="transactions_${from}_to_${to}.csv"`);
  res.send(`\uFEFF${lines.join('\r\n')}\r\n`); // BOM so Excel reads UTF-8 (₹, names)
}

/** Month-on-month comparison for a year (used by the monthly report view). */
export async function yearly(req, res) {
  const year = Number(req.query.year) || Number(todayISO().slice(0, 4));
  const rows = await query(
    `SELECT DATE_FORMAT(txn_date, '%Y-%m-01') AS month,
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0.00) AS income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0.00) AS expense
       FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ? GROUP BY month ORDER BY month`,
    [req.user.id, `${year}-01-01`, `${year}-12-31`]);
  const months = Array.from({ length: 12 }, (_, i) => {
    const m = `${year}-${String(i + 1).padStart(2, '0')}-01`;
    const r = rows.find((x) => x.month === m) ?? { income: '0.00', expense: '0.00' };
    return { month: m, income: r.income, expense: r.expense, net: subtractMoney(r.income, r.expense) };
  });
  res.json({ success: true, data: { year, months, totals: {
    income: sumMoney(months.map((m) => m.income)), expense: sumMoney(months.map((m) => m.expense)),
    net: sumMoney(months.map((m) => m.net)),
  } } });
}

