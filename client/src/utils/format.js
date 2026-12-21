/**
 * Formatting helpers. Money values arrive from the API as decimal strings
 * (e.g. "12601.12"). Intl.NumberFormat formats strings exactly, so the value
 * never has to pass through a JavaScript float for display.
 */
const currencyFormatters = new Map();

export function formatCurrency(value, currency = 'INR', { compact = false, signed = false } = {}) {
  const key = `${currency}:${compact}:${signed}`;
  if (!currencyFormatters.has(key)) {
    currencyFormatters.set(key, new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency,
      notation: compact ? 'compact' : 'standard',
      minimumFractionDigits: compact ? 0 : 2,
      maximumFractionDigits: compact ? 1 : 2,
      signDisplay: signed ? 'exceptZero' : 'auto',
    }));
  }
  return currencyFormatters.get(key).format(value ?? '0');
}

export function currencySymbol(currency = 'INR') {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value ?? currency;
}

export function formatDate(value, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!value) return '';
  // Treat YYYY-MM-DD as a calendar date, not a UTC instant.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
  return new Intl.DateTimeFormat('en-IN', options).format(date);
}

export function formatMonth(value, style = 'long') {
  if (!value) return '';
  return formatDate(`${value.slice(0, 7)}-01`, { month: style, year: 'numeric' });
}

export function formatRelative(value) {
  const date = new Date(value);
  const diff = (Date.now() - date.getTime()) / 1000;
  if (diff < 60) return 'just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} d ago`;
  return formatDate(date.toISOString().slice(0, 10));
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (d) return `${d}d ${h}h`;
  if (h) return `${h}h ${m}m`;
  if (m) return `${m}m ${s % 60}s`;
  return `${s}s`;
}

const pad = (n) => String(n).padStart(2, '0');

/** Local calendar date 'YYYY-MM-DD'. */
export function todayISO(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function currentMonth() {
  return todayISO().slice(0, 7);
}

/** Shift a 'YYYY-MM' month by n months. */
export function shiftMonth(month, n) {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

export function monthBounds(month) {
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: `${month}-${pad(new Date(y, m, 0).getDate())}` };
}

/** Clean user-typed money: strips commas/spaces; returns '' for empty. */
export function cleanAmount(value) {
  return String(value ?? '').replace(/[,\s]/g, '');
}

export const isAmount = (v) => /^\d{1,10}(\.\d{1,2})?$/.test(cleanAmount(v)) && Number(cleanAmount(v)) > 0;

export function titleCase(s) {
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
}
