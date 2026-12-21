/**
 * Loan / EMI calculations using fixed-point BigInt arithmetic.
 *
 *   EMI = P × r × (1 + r)^n / ((1 + r)^n − 1)
 *   where P = principal, r = monthly rate (annual % / 12 / 100), n = months
 *
 *   Outstanding after k payments:
 *   B_k = P × (1 + r)^k − EMI × ((1 + r)^k − 1) / r
 *
 * In practice the outstanding balance is produced by an amortization
 * schedule rounded to paise each month, which is how lenders state it.
 */
import { toPaise, fromPaise, divRound } from './money.js';

const SCALE = 10n ** 18n;

/** "9.50" -> 950n (annual rate in basis points). */
function rateToBasisPoints(annualRatePct) {
  const bp = toPaise(annualRatePct); // same 2-decimal parsing: 9.50 -> 950
  if (bp < 0n) throw new RangeError('Interest rate cannot be negative');
  return bp;
}

/** Monthly interest on a balance (paise), rounded to the nearest paisa. */
function monthlyInterest(balancePaise, rateBp) {
  return divRound(balancePaise * rateBp, 12n * 10000n);
}

/** Calculate the EMI for a loan. Returns a 2-decimal string. */
export function calculateEmi(principal, annualRatePct, tenureMonths) {
  const P = toPaise(principal);
  const n = BigInt(tenureMonths);
  if (P <= 0n) throw new RangeError('Principal must be positive');
  if (n <= 0n) throw new RangeError('Tenure must be at least one month');

  const rateBp = rateToBasisPoints(annualRatePct);
  if (rateBp === 0n) return fromPaise(divRound(P, n));

  const r = divRound(rateBp * SCALE, 12n * 10000n); // monthly rate, scaled
  let pow = SCALE; // (1 + r)^n, scaled
  for (let i = 0n; i < n; i++) pow = divRound(pow * (SCALE + r), SCALE);

  const emi = divRound(P * r * pow, (pow - SCALE) * SCALE);
  return fromPaise(emi);
}

/**
 * Full amortization schedule. The final instalment absorbs rounding so the
 * balance closes at exactly 0.00.
 */
export function buildAmortizationSchedule(principal, annualRatePct, tenureMonths, emiOverride) {
  const rateBp = rateToBasisPoints(annualRatePct);
  const emi = toPaise(emiOverride ?? calculateEmi(principal, annualRatePct, tenureMonths));
  let balance = toPaise(principal);
  const rows = [];

  for (let month = 1; month <= tenureMonths && balance > 0n; month++) {
    const interest = monthlyInterest(balance, rateBp);
    let principalPart = emi - interest;
    if (month === tenureMonths || principalPart > balance) principalPart = balance;
    const payment = principalPart + interest;
    balance -= principalPart;
    rows.push({
      month,
      payment: fromPaise(payment),
      principal: fromPaise(principalPart),
      interest: fromPaise(interest),
      balance: fromPaise(balance),
    });
  }
  return rows;
}

/** Outstanding balance after `paymentsMade` scheduled EMIs. */
export function outstandingBalance(principal, annualRatePct, tenureMonths, paymentsMade, emiOverride) {
  if (paymentsMade <= 0) return fromPaise(toPaise(principal));
  const schedule = buildAmortizationSchedule(principal, annualRatePct, tenureMonths, emiOverride);
  const row = schedule[Math.min(paymentsMade, schedule.length) - 1];
  return row.balance;
}

/** Total interest payable over the life of the loan. */
export function totalInterest(principal, annualRatePct, tenureMonths) {
  const schedule = buildAmortizationSchedule(principal, annualRatePct, tenureMonths);
  return fromPaise(schedule.reduce((acc, r) => acc + toPaise(r.interest), 0n));
}

/** One month's interest on an outstanding balance, rounded to the paisa. */
export function interestForMonth(balance, annualRatePct) {
  return fromPaise(monthlyInterest(toPaise(balance), rateToBasisPoints(annualRatePct)));
}

/**
 * Projects the remaining schedule from the current outstanding balance with a
 * fixed EMI (used after prepayments, when the original schedule no longer
 * applies). Returns { rows, paysOff } — paysOff is false when the EMI does
 * not even cover the monthly interest.
 */
export function projectPayoff(balance, annualRatePct, emi, maxMonths = 480) {
  const rateBp = rateToBasisPoints(annualRatePct);
  const emiP = toPaise(emi);
  let bal = toPaise(balance);
  const rows = [];
  if (bal <= 0n) return { rows, paysOff: true };
  if (emiP <= monthlyInterest(bal, rateBp)) return { rows, paysOff: false };

  for (let month = 1; month <= maxMonths && bal > 0n; month++) {
    const interest = monthlyInterest(bal, rateBp);
    let principalPart = emiP - interest;
    if (principalPart > bal) principalPart = bal;
    bal -= principalPart;
    rows.push({
      month,
      payment: fromPaise(principalPart + interest),
      principal: fromPaise(principalPart),
      interest: fromPaise(interest),
      balance: fromPaise(bal),
    });
  }
  return { rows, paysOff: bal === 0n };
}
