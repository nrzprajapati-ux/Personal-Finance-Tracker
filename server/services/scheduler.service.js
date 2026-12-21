/**
 * In-process scheduler (replaces a system cron job). Runs at startup, every
 * hour, and for a single user right after they sign in. Every job is
 * idempotent, so running it twice — or from two places at once — is safe:
 *
 *  1. Recurring rules: post each due occurrence (salary, rent, EMI, bills),
 *     advance next_run_date, and record the loan payment when the rule pays
 *     a loan. The rule row is locked FOR UPDATE while it is processed.
 *  2. Subscriptions that are reminder-only (no linked rule) roll their
 *     billing date forward once it has passed.
 *  3. Subscription and EMI reminders, de-duplicated per billing/due date.
 *  4. Savings-goal deadline reminders, 14 days ahead.
 */
import { query, withTransaction } from '../config/db.js';
import { env } from '../config/env.js';
import { todayISO, addDays, nextOccurrence, parseISO, shortDate } from '../utils/dates.js';
import { notify } from './notification.service.js';
import { checkBudgetAlerts } from './budget.service.js';
import { recordLoanPayment, loanSummary } from './loan.service.js';

const MAX_CATCH_UP = 120; // occurrences per rule per run (guards against runaway daily rules)

async function postDueRule(ruleId, today) {
  return withTransaction(async (conn) => {
    const [[rule]] = await conn.execute('SELECT * FROM recurring_rules WHERE id = ? FOR UPDATE', [ruleId]);
    if (!rule || !rule.is_active || rule.next_run_date > today) return { posted: [] };

    const anchorDay = parseISO(rule.start_date).d;
    const [[loan]] = await conn.execute(
      "SELECT id FROM loans WHERE recurring_rule_id = ? AND user_id = ? AND status = 'active'", [rule.id, rule.user_id]);
    const posted = [];
    let next = rule.next_run_date;
    let active = true;

    for (let i = 0; i < MAX_CATCH_UP && next <= today; i++) {
      if (rule.end_date && next > rule.end_date) { active = false; break; }
      if (rule.auto_post) {
        const [ins] = await conn.execute(
          `INSERT INTO transactions (user_id, account_id, category_id, recurring_rule_id, type, amount, txn_date, description, payment_method)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'auto')`,
          [rule.user_id, rule.account_id, rule.category_id, rule.id, rule.type, rule.amount, next, rule.description]);
        posted.push({ date: next, type: rule.type, transactionId: ins.insertId });
        if (loan) {
          try {
            await recordLoanPayment(conn, rule.user_id, loan.id, { date: next, amount: rule.amount, transactionId: ins.insertId });
          } catch (err) {
            if (err.statusCode !== 400) throw err; // loan closed mid-run: keep the posting, skip the split
          }
        }
      } else {
        await notify(rule.user_id, {
          type: 'system', severity: 'info',
          title: `${rule.description} is due`,
          message: `Your scheduled ${rule.type} of ₹${rule.amount} for ${shortDate(next)} is due. Record it when it happens.`,
          link: '/subscriptions', referenceType: 'recurring_rule', referenceId: rule.id, dedupeKey: `rule:${rule.id}:${next}`,
        }, conn);
      }
      next = nextOccurrence(next, rule.frequency, rule.interval_count, anchorDay);
    }
    if (rule.end_date && next > rule.end_date) active = false;

    await conn.execute(
      'UPDATE recurring_rules SET next_run_date = ?, is_active = ?, last_run_at = NOW() WHERE id = ?',
      [next, active ? 1 : 0, rule.id]);
    // Keep any subscription billed by this rule in step with it.
    await conn.execute(
      "UPDATE subscriptions SET next_billing_date = ? WHERE recurring_rule_id = ? AND status = 'active'", [next, rule.id]);
    return { posted, userId: rule.user_id };
  });
}

export async function runRecurringRules({ userId, today = todayISO() } = {}) {
  const rules = await query(
    `SELECT id FROM recurring_rules WHERE is_active = 1 AND next_run_date <= ? ${userId ? 'AND user_id = ?' : ''}`,
    userId ? [today, userId] : [today]);
  let count = 0;
  const expenseDates = new Map();
  for (const { id } of rules) {
    const { posted, userId: owner } = await postDueRule(id, today);
    count += posted.length;
    for (const p of posted) {
      if (p.type !== 'expense') continue;
      if (!expenseDates.has(owner)) expenseDates.set(owner, []);
      expenseDates.get(owner).push(p.date);
    }
  }
  for (const [owner, dates] of expenseDates) await checkBudgetAlerts(owner, dates);
  return count;
}

async function rollReminderOnlySubscriptions(userId, today) {
  const subs = await query(
    `SELECT id, billing_cycle, next_billing_date FROM subscriptions
      WHERE status = 'active' AND recurring_rule_id IS NULL AND next_billing_date < ? ${userId ? 'AND user_id = ?' : ''}`,
    userId ? [today, userId] : [today]);
  for (const s of subs) {
    const anchor = parseISO(s.next_billing_date).d;
    let next = s.next_billing_date;
    for (let i = 0; i < MAX_CATCH_UP && next < today; i++) next = nextOccurrence(next, s.billing_cycle, 1, anchor);
    await query('UPDATE subscriptions SET next_billing_date = ? WHERE id = ?', [next, s.id]);
  }
}

async function subscriptionReminders(userId, today) {
  const subs = await query(
    `SELECT s.* FROM subscriptions s JOIN users u ON u.id = s.user_id AND u.status = 'active'
      WHERE s.status = 'active' AND s.next_billing_date >= ?
        AND s.next_billing_date <= DATE_ADD(?, INTERVAL s.reminder_days_before DAY)
        AND (s.last_reminded_for IS NULL OR s.last_reminded_for <> s.next_billing_date)
        ${userId ? 'AND s.user_id = ?' : ''}`,
    userId ? [today, today, userId] : [today, today]);
  for (const s of subs) {
    await notify(s.user_id, {
      type: 'subscription_reminder', severity: 'info',
      title: `${s.name} renews on ${shortDate(s.next_billing_date)}`,
      message: `₹${s.amount} will be charged for ${s.name} on ${s.next_billing_date}.`,
      link: '/subscriptions', referenceType: 'subscription', referenceId: s.id, dedupeKey: `sub:${s.id}:${s.next_billing_date}`,
    });
    await query('UPDATE subscriptions SET last_reminded_for = ? WHERE id = ?', [s.next_billing_date, s.id]);
  }
}

async function emiReminders(userId, today) {
  const loans = await query(
    `SELECT l.* FROM loans l JOIN users u ON u.id = l.user_id AND u.status = 'active'
      WHERE l.status = 'active' ${userId ? 'AND l.user_id = ?' : ''}`, userId ? [userId] : []);
  const horizon = addDays(today, 3);
  for (const loan of loans) {
    const payments = await query('SELECT * FROM loan_payments WHERE loan_id = ? ORDER BY payment_date, id', [loan.id]);
    const { next_due_date: due } = loanSummary(loan, payments);
    if (!due || due < today || due > horizon || loan.last_reminded_for === due) continue;
    await notify(loan.user_id, {
      type: 'emi_reminder', severity: 'info',
      title: `${loan.name} EMI due on ${shortDate(due)}`,
      message: `Your EMI of ₹${loan.emi_amount}${loan.lender ? ` to ${loan.lender}` : ''} is due on ${due}.`,
      link: '/loans', referenceType: 'loan', referenceId: loan.id, dedupeKey: `emi:${loan.id}:${due}`,
    });
    await query('UPDATE loans SET last_reminded_for = ? WHERE id = ?', [due, loan.id]);
  }
}

async function goalDeadlineReminders(userId, today) {
  const goals = await query(
    `SELECT g.id, g.user_id, g.name, g.target_amount, g.target_date,
            COALESCE((SELECT SUM(amount) FROM goal_contributions c WHERE c.goal_id = g.id), 0.00) AS saved
       FROM savings_goals g
      WHERE g.status = 'active' AND g.target_date IS NOT NULL AND g.target_date BETWEEN ? AND ?
        ${userId ? 'AND g.user_id = ?' : ''}`,
    userId ? [today, addDays(today, 14), userId] : [today, addDays(today, 14)]);
  for (const g of goals) {
    await notify(g.user_id, {
      type: 'goal', severity: 'warning',
      title: `"${g.name}" deadline is ${shortDate(g.target_date)}`,
      message: `You have saved ₹${g.saved} of ₹${g.target_amount}. The target date is ${g.target_date}.`,
      link: '/goals', referenceType: 'goal', referenceId: g.id, dedupeKey: `goal:${g.id}:deadline`,
    });
  }
}

let running = false;

export async function runScheduledJobs({ userId, today = todayISO() } = {}) {
  if (running && !userId) return { skipped: true };
  if (!userId) running = true;
  try {
    const posted = await runRecurringRules({ userId, today });
    await rollReminderOnlySubscriptions(userId, today);
    await subscriptionReminders(userId, today);
    await emiReminders(userId, today);
    await goalDeadlineReminders(userId, today);
    return { posted };
  } finally {
    if (!userId) running = false;
  }
}

/** Start the hourly timer. Called from server.js, never in tests. */
export function startScheduler() {
  const tick = () => runScheduledJobs()
    .then((r) => { if (r.posted) console.log(`[scheduler] posted ${r.posted} recurring transaction(s)`); })
    .catch((err) => console.error('[scheduler] run failed:', err.code || err.message));
  if (!env.isTest) {
    tick();
    setInterval(tick, 60 * 60 * 1000).unref();
  }
}
