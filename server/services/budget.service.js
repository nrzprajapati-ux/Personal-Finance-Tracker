/**
 * Budgets: spent-vs-limit calculation and the alert engine.
 *
 * After any expense is created, changed or deleted, checkBudgetAlerts() runs
 * for each affected month. When spending crosses the threshold (default 80%)
 * or 100%, one notification is created. The UPDATE ... WHERE alert_x IS NULL
 * claim is atomic, and notifications.dedupe_key blocks duplicates as a second
 * guard. If spending later falls back below a level (an expense was deleted),
 * the flag is cleared so the alert can fire again if it is crossed again.
 */
import { query } from '../config/db.js';
import { percentOf, subtractMoney } from '../utils/money.js';
import { monthStart, monthEnd } from '../utils/dates.js';
import { notify } from './notification.service.js';

/** Budgets for a month with amount spent, percent and status. */
export async function budgetsWithSpending(userId, month) {
  const start = monthStart(month);
  const end = monthEnd(month);
  const rows = await query(
    `SELECT b.id, b.category_id, b.period_month, b.amount, b.alert_threshold,
            b.alert_80_sent_at, b.alert_100_sent_at,
            c.name AS category_name, c.icon AS category_icon, c.color AS category_color,
            COALESCE((
              SELECT SUM(t.amount) FROM transactions t
               WHERE t.user_id = b.user_id AND t.type = 'expense'
                 AND t.txn_date BETWEEN ? AND ?
                 AND (b.category_id IS NULL OR t.category_id = b.category_id)
            ), 0.00) AS spent
       FROM budgets b
       LEFT JOIN categories c ON c.id = b.category_id
      WHERE b.user_id = ? AND b.period_month = ?
      ORDER BY b.category_id IS NOT NULL, c.name`,
    [start, end, userId, start]);

  return rows.map((b) => {
    const pct = percentOf(b.spent, b.amount, 1);
    const n = Number(pct);
    return {
      ...b,
      category_name: b.category_id ? b.category_name : 'Overall monthly budget',
      percent: pct,
      remaining: subtractMoney(b.amount, b.spent),
      status: n >= 100 ? 'exceeded' : n >= b.alert_threshold ? 'warning' : 'ok',
    };
  });
}

/** Run the alert engine for one user and one or more months ('YYYY-MM-DD' dates). */
export async function checkBudgetAlerts(userId, dates) {
  const months = [...new Set(dates.filter(Boolean).map((d) => monthStart(d)))];
  for (const month of months) {
    const budgets = await budgetsWithSpending(userId, month);
    for (const b of budgets) {
      const pct = Number(b.percent);
      const label = b.category_id ? `${b.category_name} budget` : 'Overall monthly budget';
      const monthLabel = new Date(`${month}T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });

      if (pct >= b.alert_threshold) {
        const claimed = await query(
          'UPDATE budgets SET alert_80_sent_at = NOW() WHERE id = ? AND user_id = ? AND alert_80_sent_at IS NULL', [b.id, userId]);
        if (claimed.affectedRows && pct < 100) {
          await notify(userId, {
            type: 'budget_alert', severity: 'warning',
            title: `${label} at ${b.alert_threshold}%`,
            message: `You have used ${b.percent}% of your ${label.toLowerCase()} for ${monthLabel} (₹${b.spent} of ₹${b.amount}).`,
            link: '/budgets', referenceType: 'budget', referenceId: b.id, dedupeKey: `budget:${b.id}:80`,
          });
        }
      } else if (b.alert_80_sent_at) {
        await query('UPDATE budgets SET alert_80_sent_at = NULL WHERE id = ? AND user_id = ?', [b.id, userId]);
        await query('DELETE FROM notifications WHERE user_id = ? AND dedupe_key = ? AND is_read = 0', [userId, `budget:${b.id}:80`]);
        await query('UPDATE notifications SET dedupe_key = NULL WHERE user_id = ? AND dedupe_key = ?', [userId, `budget:${b.id}:80`]);
      }

      if (pct >= 100) {
        const claimed = await query(
          'UPDATE budgets SET alert_100_sent_at = NOW() WHERE id = ? AND user_id = ? AND alert_100_sent_at IS NULL', [b.id, userId]);
        if (claimed.affectedRows) {
          await notify(userId, {
            type: 'budget_alert', severity: 'danger',
            title: `${label} exceeded`,
            message: `You have spent ₹${b.spent} against a ${label.toLowerCase()} of ₹${b.amount} for ${monthLabel}.`,
            link: '/budgets', referenceType: 'budget', referenceId: b.id, dedupeKey: `budget:${b.id}:100`,
          });
        }
      } else if (b.alert_100_sent_at) {
        await query('UPDATE budgets SET alert_100_sent_at = NULL WHERE id = ? AND user_id = ?', [b.id, userId]);
        await query('DELETE FROM notifications WHERE user_id = ? AND dedupe_key = ? AND is_read = 0', [userId, `budget:${b.id}:100`]);
        await query('UPDATE notifications SET dedupe_key = NULL WHERE user_id = ? AND dedupe_key = ?', [userId, `budget:${b.id}:100`]);
      }
    }
  }
}
