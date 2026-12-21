/**
 * Loan state and EMI payment recording.
 *
 *  - Outstanding balance = balance_after of the latest payment (or principal).
 *  - A scheduled EMI splits into interest = round(balance × r) and
 *    principal = EMI − interest. A prepayment goes entirely to principal;
 *    the EMI stays the same and the tenure shortens.
 *  - The first EMI falls one month after start_date, on emi_day.
 */
import { toPaise, fromPaise, sumMoney, compareMoney, percentOf } from '../utils/money.js';
import { interestForMonth, projectPayoff, buildAmortizationSchedule } from '../utils/finance.js';
import { addMonths, todayISO } from '../utils/dates.js';
import { ApiError } from '../utils/ApiError.js';

export function firstEmiDate(loan) {
  return addMonths(loan.start_date, 1, loan.emi_day);
}

/** Summarise a loan from its payment rows (ordered oldest first). */
export function loanSummary(loan, payments) {
  const scheduled = payments.filter((p) => !p.is_prepayment);
  const outstanding = payments.length ? payments[payments.length - 1].balance_after : loan.principal;
  const paidTotal = sumMoney(payments.map((p) => p.amount));
  const interestPaid = sumMoney(payments.map((p) => p.interest_component));
  const principalPaid = sumMoney(payments.map((p) => p.principal_component));
  const nextDue = loan.status === 'active' ? addMonths(firstEmiDate(loan), scheduled.length, loan.emi_day) : null;
  const projection = projectPayoff(outstanding, loan.annual_interest_rate, loan.emi_amount);
  const remainingInterest = sumMoney(projection.rows.map((r) => r.interest));
  const originalSchedule = buildAmortizationSchedule(loan.principal, loan.annual_interest_rate, loan.tenure_months, loan.emi_amount);
  const originalInterest = sumMoney(originalSchedule.map((r) => r.interest));

  return {
    outstanding,
    paid_total: paidTotal,
    interest_paid: interestPaid,
    principal_paid: principalPaid,
    payments_made: scheduled.length,
    prepayments: payments.length - scheduled.length,
    remaining_months: projection.rows.length,
    pays_off: projection.paysOff,
    next_due_date: nextDue,
    payoff_date: projection.rows.length ? addMonths(nextDue ?? todayISO(), projection.rows.length - 1, loan.emi_day) : null,
    remaining_interest: remainingInterest,
    total_interest_original: originalInterest,
    progress_percent: percentOf(principalPaid, loan.principal, 1),
    projection: projection.rows,
  };
}

/**
 * Insert a loan payment inside an open DB transaction (conn). Locks the loan
 * row so two payments can never compute from the same balance.
 */
export async function recordLoanPayment(conn, userId, loanId, { date, amount, isPrepayment = false, transactionId = null }) {
  const [[loan]] = await conn.execute('SELECT * FROM loans WHERE id = ? AND user_id = ? FOR UPDATE', [loanId, userId]);
  if (!loan) throw ApiError.notFound('Loan not found');
  if (loan.status !== 'active') throw ApiError.badRequest('This loan is already closed');

  const [[last]] = await conn.execute(
    'SELECT balance_after FROM loan_payments WHERE loan_id = ? ORDER BY payment_date DESC, id DESC LIMIT 1', [loanId]);
  const balance = last ? last.balance_after : loan.principal;

  const interest = isPrepayment ? '0.00' : interestForMonth(balance, loan.annual_interest_rate);
  let pay = amount ?? loan.emi_amount;
  if (compareMoney(pay, interest) <= 0) {
    throw ApiError.badRequest(`Payment must be more than this month's interest of ₹${interest}`, { amount: `Must exceed ₹${interest} interest` });
  }
  let principal = fromPaise(toPaise(pay) - toPaise(interest));
  if (compareMoney(principal, balance) > 0) { // final payment: pay only what is owed
    principal = balance;
    pay = fromPaise(toPaise(principal) + toPaise(interest));
  }
  const balanceAfter = fromPaise(toPaise(balance) - toPaise(principal));

  const [result] = await conn.execute(
    `INSERT INTO loan_payments (loan_id, user_id, transaction_id, payment_date, amount, principal_component, interest_component, balance_after, is_prepayment)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [loanId, userId, transactionId, date, pay, principal, interest, balanceAfter, isPrepayment ? 1 : 0]);

  if (toPaise(balanceAfter) === 0n) {
    await conn.execute("UPDATE loans SET status = 'closed' WHERE id = ?", [loanId]);
    if (loan.recurring_rule_id) await conn.execute('UPDATE recurring_rules SET is_active = 0 WHERE id = ? AND user_id = ?', [loan.recurring_rule_id, userId]);
  }
  return { id: result.insertId, amount: pay, principal, interest, balanceAfter, closed: toPaise(balanceAfter) === 0n, loan };
}
