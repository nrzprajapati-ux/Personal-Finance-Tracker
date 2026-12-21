/** Upcoming money movements in a date window: recurring rules, EMIs and reminder-only subscriptions. */
import { query } from '../config/db.js';
import { nextOccurrence, parseISO } from '../utils/dates.js';
import { loanSummary } from './loan.service.js';

export async function upcomingPayments(userId, from, to) {
  const items = [];

  const rules = await query(
    `SELECT r.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color, a.name AS account_name,
            l.id AS loan_id, s.id AS subscription_id
       FROM recurring_rules r
       LEFT JOIN categories c ON c.id = r.category_id
       JOIN accounts a ON a.id = r.account_id
       LEFT JOIN loans l ON l.recurring_rule_id = r.id
       LEFT JOIN subscriptions s ON s.recurring_rule_id = r.id
      WHERE r.user_id = ? AND r.is_active = 1 AND r.next_run_date <= ?`, [userId, to]);
  for (const r of rules) {
    const anchor = parseISO(r.start_date).d;
    for (let d = r.next_run_date, i = 0; d <= to && i < 62; d = nextOccurrence(d, r.frequency, r.interval_count, anchor), i++) {
      if (r.end_date && d > r.end_date) break;
      if (d < from) continue;
      items.push({
        date: d, type: r.type, amount: r.amount, title: r.description,
        kind: r.loan_id ? 'emi' : r.subscription_id ? 'subscription' : 'recurring',
        auto_post: !!r.auto_post, account_name: r.account_name,
        category_name: r.category_name, category_icon: r.category_icon, category_color: r.category_color,
      });
    }
  }

  // Loans without an auto-pay rule: EMI reminders only.
  const loans = await query("SELECT * FROM loans WHERE user_id = ? AND status = 'active' AND recurring_rule_id IS NULL", [userId]);
  for (const loan of loans) {
    const payments = await query('SELECT * FROM loan_payments WHERE loan_id = ? ORDER BY payment_date, id', [loan.id]);
    const { next_due_date: due } = loanSummary(loan, payments);
    if (due && due >= from && due <= to) {
      items.push({ date: due, type: 'expense', amount: loan.emi_amount, title: `${loan.name} EMI`, kind: 'emi', auto_post: false,
        category_name: 'EMI & Loans', category_icon: 'landmark', category_color: '#64748B' });
    }
  }

  // Subscriptions without a rule.
  const subs = await query(
    `SELECT s.*, c.name AS category_name, c.icon AS category_icon, c.color AS category_color
       FROM subscriptions s LEFT JOIN categories c ON c.id = s.category_id
      WHERE s.user_id = ? AND s.status = 'active' AND s.recurring_rule_id IS NULL AND s.next_billing_date BETWEEN ? AND ?`,
    [userId, from, to]);
  for (const s of subs) {
    items.push({ date: s.next_billing_date, type: 'expense', amount: s.amount, title: s.name, kind: 'subscription', auto_post: false,
      category_name: s.category_name, category_icon: s.category_icon, category_color: s.category_color });
  }

  return items.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));
}
