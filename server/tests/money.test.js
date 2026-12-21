import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toPaise, fromPaise, sumMoney, addMoney, subtractMoney, percentOf, isValidAmount, divRound } from '../utils/money.js';

test('toPaise / fromPaise round-trip', () => {
  assert.equal(toPaise('1234.5'), 123450n);
  assert.equal(toPaise('0.07'), 7n);
  assert.equal(toPaise(250), 25000n);
  assert.equal(toPaise('-12.30'), -1230n);
  assert.equal(fromPaise(123450n), '1234.50');
  assert.equal(fromPaise(-5n), '-0.05');
});

test('avoids floating-point drift', () => {
  // 0.1 + 0.2 !== 0.3 in IEEE-754, but must be exact here
  assert.equal(addMoney('0.10', '0.20'), '0.30');
  assert.equal(sumMoney(Array(10).fill('0.10')), '1.00');
  assert.equal(subtractMoney('100.00', '33.33'), '66.67');
});

test('rejects invalid or over-precise input', () => {
  assert.throws(() => toPaise('12.345'));
  assert.throws(() => toPaise('abc'));
  assert.throws(() => toPaise(0.1 + 0.2));
  assert.throws(() => toPaise(''));
});

test('percentOf and divRound', () => {
  assert.equal(percentOf('80', '100'), '80.00');
  assert.equal(percentOf('1', '3'), '33.33');
  assert.equal(percentOf('5', '0'), '0.00');
  assert.equal(divRound(5n, 2n), 3n);
  assert.equal(divRound(-5n, 2n), -3n);
});

test('isValidAmount enforces DECIMAL(12,2) range', () => {
  assert.equal(isValidAmount('9999999999.99'), true);
  assert.equal(isValidAmount('10000000000.00'), false);
  assert.equal(isValidAmount('0'), false);
  assert.equal(isValidAmount('0', { allowZero: true }), true);
  assert.equal(isValidAmount('-1'), false);
});
