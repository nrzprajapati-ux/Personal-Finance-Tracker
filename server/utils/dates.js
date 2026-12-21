/**
 * Calendar-date helpers. Dates travel as 'YYYY-MM-DD' strings (mysql2 is
 * configured with dateStrings for DATE columns), so no timezone can shift a
 * calendar day. "Today" is the server's local calendar date.
 */

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date of a JS Date as 'YYYY-MM-DD'. */
export function toISODate(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayISO() {
  return toISODate(new Date());
}

/** Parse 'YYYY-MM-DD' into { y, m, d } (m is 1-12). */
export function parseISO(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return { y, m, d };
}

export function daysInMonth(y, m) {
  return new Date(y, m, 0).getDate();
}

/** Add whole months, clamping the day (31 Jan + 1 month -> 28/29 Feb). */
export function addMonths(iso, months, preferredDay) {
  const { y, m, d } = parseISO(iso);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const day = Math.min(preferredDay ?? d, daysInMonth(ny, nm));
  return `${ny}-${pad(nm)}-${pad(day)}`;
}

export function addDays(iso, days) {
  const { y, m, d } = parseISO(iso);
  return toISODate(new Date(y, m - 1, d + days));
}

/** First day of the month for a date or 'YYYY-MM'. */
export function monthStart(isoOrMonth) {
  return `${isoOrMonth.slice(0, 7)}-01`;
}

export function monthEnd(isoOrMonth) {
  const { y, m } = parseISO(monthStart(isoOrMonth));
  return `${y}-${pad(m)}-${pad(daysInMonth(y, m))}`;
}

/** Whole days from a to b (b - a). */
export function diffDays(a, b) {
  const A = parseISO(a); const B = parseISO(b);
  return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 86_400_000);
}

/** Advance a date by one schedule step. */
export function nextOccurrence(iso, frequency, interval = 1, anchorDay) {
  switch (frequency) {
    case 'daily': return addDays(iso, interval);
    case 'weekly': return addDays(iso, 7 * interval);
    case 'monthly': return addMonths(iso, interval, anchorDay);
    case 'quarterly': return addMonths(iso, 3 * interval, anchorDay);
    case 'yearly': return addMonths(iso, 12 * interval, anchorDay);
    default: throw new RangeError(`Unknown frequency: ${frequency}`);
  }
}

export function isISODate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const { y, m, d } = parseISO(value);
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
}

/** Short human label, e.g. '10 Jan'. */
export function shortDate(iso) {
  const { y, m, d } = parseISO(iso);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}
