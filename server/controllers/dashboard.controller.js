import { query } from '../config/db.js';
import { sumMoney, subtractMoney, percentOf } from '../utils/money.js';
import { todayISO, monthStart, monthEnd, addMonths, addDays } from '../utils/dates.js';
import { budgetsWithSpending } from '../services/budget.service.js';
import { healthScore } from '../services/insights.service.js';
import { upcomingPayments } from '../services/upcoming.service.js';

export async function getDashboard(req, res) {
  const userId = req.user.id;
  const today = todayISO();
  const month = req.query.month ? `${req.query.month}-01` : monthStart(today);
  const prevMonth = addMonths(month, -1);
  const trendStart = addMonths(month, -5);

  const [balances, monthTotals, trendRows, categoryRows, recent, goals, [{ unread }]] = await Promise.all([
    query(`SELECT v.account_id, v.name, v.type, v.is_savings, v.current_balance, a.color
             FROM v_account_balances v JOIN accounts a ON a.id = v.account_id
            WHERE v.user_id = ? AND a.is_archived = 0 ORDER BY a.id`, [userId]),
    query(`SELECT DATE_FORMAT(txn_date, '%Y-%m-01') AS month,
                  COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0.00) AS income,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0.00) AS expense
             FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ?
            GROUP BY month`, [userId, prevMonth, monthEnd(month)]),
    query(`SELECT DATE_FORMAT(txn_date, '%Y-%m-01') AS month,
                  COALESCE(SUM(CASE WHEN type = 'income' THEN amount END), 0.00) AS income,
                  COALESCE(SUM(CASE WHEN type = 'expense' THEN amount END), 0.00) AS expense
             FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ?
            GROUP BY month ORDER BY month`, [userId, trendStart, monthEnd(month)]),
    query(`SELECT c.id, c.name, c.color, c.icon, SUM(t.amount) AS total, COUNT(*) AS count
             FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
            WHERE t.user_id = ? AND t.type = 'expense' AND t.txn_date BETWEEN ? AND ?
            GROUP BY c.id, c.name, c.color, c.icon ORDER BY total DESC`, [userId, month, monthEnd(month)]),
    query(`SELECT t.id, t.type, t.amount, t.txn_date, t.description, a.name AS account_name, ta.name AS to_account_name,
                  c.name AS category_name, c.icon AS category_icon, c.color AS category_color
             FROM transactions t JOIN accounts a ON a.id = t.account_id
             LEFT JOIN accounts ta ON ta.id = t.to_account_id LEFT JOIN categories c ON c.id = t.category_id
            WHERE t.user_id = ? ORDER BY t.txn_date DESC, t.id DESC LIMIT 6`, [userId]),
    query(`SELECT g.id, g.name, g.target_amount, g.target_date, g.icon, g.color, g.status,
                  COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id), 0.00) AS saved
             FROM savings_goals g WHERE g.user_id = ? AND g.status = 'active' ORDER BY g.target_date IS NULL, g.target_date LIMIT 4`, [userId]),
    query('SELECT COUNT(*) AS unread FROM notifications WHERE user_id = ? AND is_read = 0', [userId]),
  ]);

  const cur = monthTotals.find((r) => r.month === month) ?? { income: '0.00', expense: '0.00' };
  const prev = monthTotals.find((r) => r.month === prevMonth) ?? { income: '0.00', expense: '0.00' };
  const net = subtractMoney(cur.income, cur.expense);
  const prevNet = subtractMoney(prev.income, prev.expense);
  const change = (a, b) => (Number(b) === 0 ? null : Number(percentOf(subtractMoney(a, b), b.replace('-', ''), 1)));

  const trend = Array.from({ length: 6 }, (_, i) => {
    const m = addMonths(trendStart, i);
    const row = trendRows.find((r) => r.month === m);
    return { month: m, income: row?.income ?? '0.00', expense: row?.expense ?? '0.00' };
  });

  const totalExpense = sumMoney(categoryRows.map((r) => r.total));
  const [budgets, health, upcoming] = await Promise.all([
    budgetsWithSpending(userId, month),
    healthScore(userId, today),
    upcomingPayments(userId, today, addDays(today, 30)),
  ]);

  res.json({
    success: true,
    data: {
      month,
      summary: {
        net_worth: sumMoney(balances.map((b) => b.current_balance)),
        savings_balance: sumMoney(balances.filter((b) => b.is_savings).map((b) => b.current_balance)),
        income: cur.income,
        expense: cur.expense,
        net,
        savings_rate: Number(cur.income) > 0 ? percentOf(net, cur.income, 1) : null,
        income_change: change(cur.income, prev.income),
        expense_change: change(cur.expense, prev.expense),
        net_change: change(net, prevNet),
      },
      accounts: balances.map((b) => ({ ...b, is_savings: !!b.is_savings })),
      trend,
      categories: categoryRows.map((r) => ({
        ...r, name: r.name ?? 'Uncategorised', color: r.color ?? '#94A3B8',
        percent: percentOf(r.total, totalExpense, 1),
      })),
      budgets,
      goals: goals.map((g) => ({ ...g, percent: percentOf(g.saved, g.target_amount, 1) })),
      recent,
      upcoming: upcoming.slice(0, 6),
      health,
      unread_notifications: unread,
    },
  });
}
