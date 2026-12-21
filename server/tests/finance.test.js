import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateEmi, buildAmortizationSchedule, outstandingBalance, totalInterest } from '../utils/finance.js';

test('EMI matches the standard reducing-balance formula', () => {
  assert.equal(calculateEmi('600000', '9.50', 60), '12601.12');
  assert.equal(calculateEmi('100000', '12', 12), '8884.88');
  assert.equal(calculateEmi('5000000', '8.50', 240), '43391.16');
});

test('zero-interest loan splits principal evenly', () => {
  assert.equal(calculateEmi('12000', '0', 12), '1000.00');
});

test('amortization schedule closes at exactly zero', () => {
  const rows = buildAmortizationSchedule('600000', '9.50', 60);
  assert.equal(rows.length, 60);
  assert.equal(rows.at(-1).balance, '0.00');
  assert.equal(rows[0].interest, '4750.00'); // 600000 × 9.5% / 12
  assert.equal(rows[0].principal, '7851.12');
});

test('outstanding balance after k payments', () => {
  assert.equal(outstandingBalance('600000', '9.50', 60, 0), '600000.00');
  assert.equal(outstandingBalance('600000', '9.50', 60, 1), '592148.88');
  assert.equal(outstandingBalance('600000', '9.50', 60, 60), '0.00');
});

test('total interest is positive and consistent', () => {
  // Final instalment absorbs per-month paise rounding, so this is 6618.53
  assert.equal(totalInterest('100000', '12', 12), '6618.53');
  const rows = buildAmortizationSchedule('100000', '12', 12);
  const principalPaid = rows.reduce((s, r) => s + BigInt(r.principal.replace('.', '')), 0n);
  assert.equal(principalPaid, 10000000n); // exactly 100000.00
});

test('rejects invalid loan inputs', () => {
  assert.throws(() => calculateEmi('0', '10', 12));
  assert.throws(() => calculateEmi('1000', '10', 0));
  assert.throws(() => calculateEmi('1000', '-1', 12));
});
