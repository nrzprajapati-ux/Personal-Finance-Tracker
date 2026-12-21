/**
 * Decimal-safe money helpers.
 *
 * All arithmetic is done on BigInt paise (1/100 of the currency unit), never
 * on JavaScript floating-point numbers. mysql2 returns DECIMAL columns as
 * strings (decimalNumbers: false), which feed straight into toPaise().
 */

const MONEY_PATTERN = /^(-)?(\d+)(?:\.(\d{1,2}))?$/;

/** Divide two BigInts, rounding half away from zero. */
export function divRound(numerator, denominator) {
  if (denominator === 0n) throw new RangeError('Division by zero');
  const negative = (numerator < 0n) !== (denominator < 0n);
  const n = numerator < 0n ? -numerator : numerator;
  const d = denominator < 0n ? -denominator : denominator;
  const q = (n * 2n + d) / (d * 2n);
  return negative ? -q : q;
}

/** Convert "1234.5" / "1234.50" / 1234 / 123450n(paise passthrough not allowed) to BigInt paise. */
export function toPaise(value) {
  if (typeof value === 'bigint') {
    throw new TypeError('toPaise expects a decimal string or number, not a BigInt');
  }
  if (value === null || value === undefined || value === '') {
    throw new TypeError('Money value is required');
  }
  const text = typeof value === 'number' ? numberToPlainString(value) : String(value).trim();
  const match = MONEY_PATTERN.exec(text);
  if (!match) throw new TypeError(`Invalid money value: ${value}`);
  const [, sign, whole, fraction = ''] = match;
  const paise = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  return sign ? -paise : paise;
}

/** Convert BigInt paise back to a fixed 2-decimal string for MySQL / JSON. */
export function fromPaise(paise) {
  if (typeof paise !== 'bigint') throw new TypeError('fromPaise expects a BigInt');
  const negative = paise < 0n;
  const abs = negative ? -paise : paise;
  const whole = abs / 100n;
  const fraction = (abs % 100n).toString().padStart(2, '0');
  return `${negative ? '-' : ''}${whole}.${fraction}`;
}

/** Sum any number of money values, returning a 2-decimal string. */
export function sumMoney(values) {
  return fromPaise(values.reduce((acc, v) => acc + toPaise(v), 0n));
}

export function addMoney(a, b) {
  return fromPaise(toPaise(a) + toPaise(b));
}

export function subtractMoney(a, b) {
  return fromPaise(toPaise(a) - toPaise(b));
}

export function compareMoney(a, b) {
  const diff = toPaise(a) - toPaise(b);
  return diff === 0n ? 0 : diff > 0n ? 1 : -1;
}

/** Percentage of part/whole with given decimals, as a string (e.g. "82.35"). */
export function percentOf(part, whole, decimals = 2) {
  const w = toPaise(whole);
  if (w === 0n) return (0).toFixed(decimals);
  const scale = 10n ** BigInt(decimals);
  const scaled = divRound(toPaise(part) * 100n * scale, w);
  const negative = scaled < 0n;
  const abs = negative ? -scaled : scaled;
  const intPart = abs / scale;
  const frac = decimals > 0 ? '.' + (abs % scale).toString().padStart(decimals, '0') : '';
  return `${negative ? '-' : ''}${intPart}${frac}`;
}

/** Validate that a value is a positive money amount within DECIMAL(12,2). */
export function isValidAmount(value, { allowZero = false } = {}) {
  try {
    const p = toPaise(value);
    if (p < 0n || (!allowZero && p === 0n)) return false;
    return p <= 9999999999_99n; // DECIMAL(12,2) max = 9,999,999,999.99
  } catch {
    return false;
  }
}

function numberToPlainString(n) {
  if (!Number.isFinite(n)) throw new TypeError(`Invalid money value: ${n}`);
  // toFixed(2) is safe for formatting a finite number that already has <= 2 decimals;
  // reject values with more precision instead of silently rounding.
  const text = n.toString();
  if (/e/i.test(text)) throw new TypeError(`Invalid money value: ${n}`);
  return text;
}
