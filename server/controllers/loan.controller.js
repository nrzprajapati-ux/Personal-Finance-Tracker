import { query, withTransaction } from '../config/db.js';
import { ApiError } from '../utils/ApiError.js';
import { sumMoney } from '../utils/money.js';
import { calculateEmi, buildAmortizationSchedule, totalInterest } from '../utils/finance.js';
import { todayISO, addMonths } from '../utils/dates.js';
import { findOwned, getOwnedAccount, systemCategoryId } from '../services/ownership.service.js';
import { loanSummary, recordLoanPayment, firstEmiDate } from '../services/loan.service.js';
import { checkBudgetAlerts } from '../services/budget.service.js';

async function loadLoan(userId, id) {
  const [loan] = await query(
    `SELECT l.*, a.name AS account_name, r.is_active AS auto_pay_active
       FROM loans l LEFT JOIN accounts a ON a.id = l.account_id LEFT JOIN recurring_rules r ON r.id = l.recurring_rule_id
      WHERE l.id = ? AND l.user_id = ?`, [id, userId]);
  if (!loan) throw ApiError.notFound('Loan not found');
  const payments = await query(
    `SELECT p.*, t.description AS transaction_description FROM loan_payments p
       LEFT JOIN transactions t ON t.id = p.transaction_id
      WHERE p.loan_id = ? AND p.user_id = ? ORDER BY p.payment_date, p.id`, [loan.id, userId]);
  return { loan, payments };
}

function present(loan, payments, { full = false } = {}) {
  const summary = loanSummary(loan, payments);
  const { projection, ...rest } = summary;
  const base = { ...loan, auto_pay: !!(loan.recurring_rule_id && loan.auto_pay_active), ...rest };
  if (!full) return base;
  // Chart: actual balance after each past payment, then the projected balance.
  const chart = [{ label: 'Start', balance: loan.principal, kind: 'actual' }]
    .concat(payments.map((p) => ({ label: p.payment_date.slice(0, 7), balance: p.balance_after, kind: 'actual' })))
    .concat(projection.map((r, i) => ({ label: `+${i + 1}`, balance: r.balance, kind: 'projected' })));
  return {
    ...base,
    payments: [...payments].reverse(),
    projection,
    original_schedule: buildAmortizationSchedule(loan.principal, loan.annual_interest_rate, loan.tenure_months, loan.emi_amount),
    chart,
  };
}

export async function listLoans(req, res) {
  const loans = await query(
    `SELECT l.*, a.name AS account_name, r.is_active AS auto_pay_active FROM loans l
       LEFT JOIN accounts a ON a.id = l.account_id LEFT JOIN recurring_rules r ON r.id = l.recurring_rule_id
      WHERE l.user_id = ? ORDER BY l.status, l.start_date`, [req.user.id]);
  const out = [];
  for (const loan of loans) {
    const payments = await query('SELECT * FROM loan_payments WHERE loan_id = ? ORDER BY payment_date, id', [loan.id]);
    out.push(present(loan, payments));
  }
  const active = out.filter((l) => l.status === 'active');
  res.json({
    success: true,
    data: {
      loans: out,
      totals: {
        outstanding: sumMoney(active.map((l) => l.outstanding)),
        monthly_emi: sumMoney(active.map((l) => l.emi_amount)),
        interest_paid: sumMoney(out.map((l) => l.interest_paid)),
      },
    },
  });
}

export async function getLoan(req, res) {
  const { loan, payments } = await loadLoan(req.user.id, req.params.id);
  res.json({ success: true, data: present(loan, payments, { full: true }) });
}

/** Stateless EMI calculator. */
export async function calculate(req, res) {
  const { principal, annual_interest_rate: rate, tenure_months: n } = req.valid;
  const emi = calculateEmi(principal, rate, n);
  const schedule = buildAmortizationSchedule(principal, rate, n);
  const interest = totalInterest(principal, rate, n);
  res.json({ success: true, data: { emi, total_interest: interest, total_payment: sumMoney([principal, interest]), schedule } });
}

async function createAutoPayRule(conn, userId, loan) {
  const categoryId = await systemCategoryId('EMI & Loans', 'expense');
  const first = firstEmiDate(loan);
  const [r] = await conn.execute(
    `INSERT INTO recurring_rules (user_id, account_id, category_id, type, amount, description, frequency, interval_count, start_date, next_run_date, auto_post)
     VALUES (?, ?, ?, 'expense', ?, ?, 'monthly', 1, ?, ?, 1)`,
    [userId, loan.account_id, categoryId, loan.emi_amount, `${loan.name} EMI`.slice(0, 160), first, loan.next_due ?? first]);
  await conn.execute('UPDATE loans SET recurring_rule_id = ? WHERE id = ?', [r.insertId, loan.id]);
}

export async function createLoan(req, res) {
  const v = req.valid;
  if (v.account_id) await getOwnedAccount(req.user.id, v.account_id);
  if (v.auto_pay && !v.account_id) throw ApiError.badRequest('Choose the account EMIs are paid from', { account_id: 'Required for auto-pay' });
  const emi = v.emi_amount || calculateEmi(v.principal, v.annual_interest_rate, v.tenure_months);

  const id = await withTransaction(async (conn) => {
    const [r] = await conn.execute(
      `INSERT INTO loans (user_id, account_id, name, lender, loan_type, principal, annual_interest_rate, tenure_months, emi_amount, start_date, emi_day)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, v.account_id ?? null, v.name, v.lender || null, v.loan_type || 'other', v.principal, v.annual_interest_rate,
        v.tenure_months, emi, v.start_date, v.emi_day]);
    const loan = { id: r.insertId, account_id: v.account_id, name: v.name, emi_amount: emi, start_date: v.start_date, emi_day: v.emi_day };
    if (v.auto_pay) {
      // Only automate future EMIs; anything already due is recorded by hand.
      let next = firstEmiDate(loan);
      const today = todayISO();
      while (next < today) next = addMonths(next, 1, v.emi_day);
      await createAutoPayRule(conn, req.user.id, { ...loan, next_due: next });
    }
    return r.insertId;
  });
  res.status(201).json({ success: true, data: { id } });
}

export async function updateLoan(req, res) {
  const loan = await findOwned('loans', req.params.id, req.user.id, 'Loan');
  const v = req.valid;
  const [{ n: paymentCount }] = await query('SELECT COUNT(*) AS n FROM loan_payments WHERE loan_id = ?', [loan.id]);
  const termsChanged = ['principal', 'annual_interest_rate', 'tenure_months', 'start_date']
    .some((k) => v[k] !== undefined && String(v[k]) !== String(loan[k]));
  if (termsChanged && paymentCount > 0) {
    throw ApiError.badRequest('Loan terms cannot change after payments are recorded. Delete the payments first or add a new loan.');
  }
  if (v.account_id) await getOwnedAccount(req.user.id, v.account_id, { allowArchived: true });

  const next = {
    name: v.name ?? loan.name, lender: v.lender !== undefined ? (v.lender || null) : loan.lender,
    loan_type: v.loan_type ?? loan.loan_type, principal: v.principal ?? loan.principal,
    annual_interest_rate: v.annual_interest_rate ?? loan.annual_interest_rate, tenure_months: v.tenure_months ?? loan.tenure_months,
    start_date: v.start_date ?? loan.start_date, emi_day: v.emi_day ?? loan.emi_day,
    account_id: v.account_id !== undefined ? (v.account_id || null) : loan.account_id,
  };
  next.emi_amount = v.emi_amount || (termsChanged ? calculateEmi(next.principal, next.annual_interest_rate, next.tenure_months) : loan.emi_amount);

  await withTransaction(async (conn) => {
    await conn.execute(
      `UPDATE loans SET name = ?, lender = ?, loan_type = ?, principal = ?, annual_interest_rate = ?, tenure_months = ?,
              emi_amount = ?, start_date = ?, emi_day = ?, account_id = ? WHERE id = ? AND user_id = ?`,
      [next.name, next.lender, next.loan_type, next.principal, next.annual_interest_rate, next.tenure_months,
        next.emi_amount, next.start_date, next.emi_day, next.account_id, loan.id, req.user.id]);
    if (loan.recurring_rule_id) {
      if (v.auto_pay === false || !next.account_id) {
        await conn.execute('UPDATE recurring_rules SET is_active = 0 WHERE id = ? AND user_id = ?', [loan.recurring_rule_id, req.user.id]);
      } else {
        await conn.execute(
          `UPDATE recurring_rules SET amount = ?, account_id = ?, description = ?, is_active = IF(? = 'active', 1, 0)
            WHERE id = ? AND user_id = ?`,
          [next.emi_amount, next.account_id, `${next.name} EMI`.slice(0, 160), loan.status, loan.recurring_rule_id, req.user.id]);
      }
    } else if (v.auto_pay && next.account_id && loan.status === 'active') {
      const payments = (await conn.execute('SELECT * FROM loan_payments WHERE loan_id = ? ORDER BY payment_date, id', [loan.id]))[0];
      const due = loanSummary({ ...loan, ...next }, payments).next_due_date;
      await createAutoPayRule(conn, req.user.id, { ...loan, ...next, next_due: due });
    }
  });
  res.json({ success: true, data: { id: loan.id } });
}

export async function deleteLoan(req, res) {
  const loan = await findOwned('loans', req.params.id, req.user.id, 'Loan');
  await withTransaction(async (conn) => {
    await conn.execute('DELETE FROM loans WHERE id = ? AND user_id = ?', [loan.id, req.user.id]);
    // The auto-pay rule only exists for this loan; past EMI transactions are kept.
    if (loan.recurring_rule_id) await conn.execute('DELETE FROM recurring_rules WHERE id = ? AND user_id = ?', [loan.recurring_rule_id, req.user.id]);
  });
  res.json({ success: true, data: { id: loan.id } });
}

/** Record an EMI or prepayment; optionally post the matching expense transaction. */
export async function addPayment(req, res) {
  const loan = await findOwned('loans', req.params.id, req.user.id, 'Loan');
  const { payment_date: date, amount, is_prepayment: pre, account_id: accountId, record_transaction: record } = req.valid;
  const day = date || todayISO();
  const fromAccount = record ? (accountId || loan.account_id) : null;
  if (record && !fromAccount) throw ApiError.badRequest('Choose the account this was paid from', { account_id: 'Choose an account' });
  if (fromAccount) await getOwnedAccount(req.user.id, fromAccount);

  const result = await withTransaction(async (conn) => {
    const payment = await recordLoanPayment(conn, req.user.id, loan.id, { date: day, amount: amount || null, isPrepayment: !!pre });
    if (fromAccount) {
      const categoryId = await systemCategoryId('EMI & Loans', 'expense');
      const [t] = await conn.execute(
        `INSERT INTO transactions (user_id, account_id, category_id, type, amount, txn_date, description, payment_method)
         VALUES (?, ?, ?, 'expense', ?, ?, ?, 'bank')`,
        [req.user.id, fromAccount, categoryId, payment.amount, day, `${loan.name} ${pre ? 'prepayment' : 'EMI'}`.slice(0, 160)]);
      await conn.execute('UPDATE loan_payments SET transaction_id = ? WHERE id = ?', [t.insertId, payment.id]);
    }
    return payment;
  });
  if (fromAccount) await checkBudgetAlerts(req.user.id, [day]);
  res.status(201).json({ success: true, data: result });
}

/** Only the most recent payment can be removed, so balances stay consistent. */
export async function deletePayment(req, res) {
  const loan = await findOwned('loans', req.params.id, req.user.id, 'Loan');
  const [latest] = await query(
    'SELECT * FROM loan_payments WHERE loan_id = ? AND user_id = ? ORDER BY payment_date DESC, id DESC LIMIT 1', [loan.id, req.user.id]);
  if (!latest || latest.id !== Number(req.params.pid)) throw ApiError.badRequest('Only the most recent payment can be deleted');
  await withTransaction(async (conn) => {
    await conn.execute('DELETE FROM loan_payments WHERE id = ?', [latest.id]);
    if (req.query.delete_transaction === 'true' && latest.transaction_id) {
      await conn.execute('DELETE FROM transactions WHERE id = ? AND user_id = ?', [latest.transaction_id, req.user.id]);
    }
    if (loan.status === 'closed') await conn.execute("UPDATE loans SET status = 'active' WHERE id = ?", [loan.id]);
  });
  if (req.query.delete_transaction === 'true') await checkBudgetAlerts(req.user.id, [latest.payment_date]);
  res.json({ success: true, data: { id: latest.id } });
}
