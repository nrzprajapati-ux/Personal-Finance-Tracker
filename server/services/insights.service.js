/**
 * Insights: financial health score, unusual spending, spending forecast and
 * category comparison. Formulas are documented in docs/ARCHITECTURE.md §4.
 *
 * Money totals come from SQL SUM() on DECIMAL columns (exact). Ratios and
 * statistics (mean, σ, regression) are dimensionless or estimates, so they
 * are computed with ordinary JS numbers and rounded for display.
 * Everything here is informational only — not financial advice.
 */
import { query } from '../config/db.js';
import { todayISO, monthStart, addMonths, addDays, monthEnd, diffDays } from '../utils/dates.js';

const clamp = (n, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, n));
const round = (n, d = 0) => Math.round(n * 10 ** d) / 10 ** d;
const money = (n) => (Math.round(n * 100) / 100).toFixed(2);
const linear = (x, x0, x1) => clamp(((x - x0) / (x1 - x0)) * 100); // x0 -> 0, x1 -> 100

/** Full calendar months before the current one, oldest first: ['2026-09-01', ...]. */
function lastFullMonths(n, today = todayISO()) {
  const current = monthStart(today);
  return Array.from({ length: n }, (_, i) => addMonths(current, i - n));
}

async function monthlySummary(userId, fromMonth, toMonthExclusive) {
  const rows = await query(
    `SELECT DATE_FORMAT(txn_date, '%Y-%m-01') AS month,
            SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) AS income,
            SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS expense
       FROM transactions WHERE user_id = ? AND type IN ('income','expense') AND txn_date >= ? AND txn_date < ?
      GROUP BY month ORDER BY month`, [userId, fromMonth, toMonthExclusive]);
  return rows;
}

// ------------------------------------------------------------ health score

export async function healthScore(userId, today = todayISO()) {
  const months = lastFullMonths(3, today);
  const from = months[0];
  const to = monthStart(today);
  const summary = await monthlySummary(userId, from, to);
  const income = summary.reduce((s, r) => s + Number(r.income), 0);
  const expense = summary.reduce((s, r) => s + Number(r.expense), 0);
  const monthsWithData = summary.length;
  const avgIncome = monthsWithData ? income / monthsWithData : 0;
  const avgExpense = monthsWithData ? expense / monthsWithData : 0;

  const components = [];

  // 1. Savings rate (30%): 20%+ -> 100, 0% or less -> 0
  if (income > 0) {
    const rate = (income - expense) / income;
    components.push({ key: 'savings_rate', label: 'Savings rate', weight: 30, score: round(linear(rate, 0, 0.2)),
      value: `${round(rate * 100, 1)}%`, detail: 'Share of income kept over the last 3 full months. 20% or more scores full marks.' });
  } else {
    components.push({ key: 'savings_rate', label: 'Savings rate', weight: 30, score: null, value: '—', detail: 'No income recorded in the last 3 full months.' });
  }

  // 2. Budget adherence (25%): share of category budgets kept within limit
  const budgets = await query(
    `SELECT b.amount,
            COALESCE((SELECT SUM(t.amount) FROM transactions t WHERE t.user_id = b.user_id AND t.type = 'expense'
                        AND t.category_id = b.category_id
                        AND t.txn_date >= b.period_month AND t.txn_date < DATE_ADD(b.period_month, INTERVAL 1 MONTH)), 0) AS spent
       FROM budgets b WHERE b.user_id = ? AND b.category_id IS NOT NULL AND b.period_month >= ? AND b.period_month < ?`,
    [userId, from, to]);
  if (budgets.length) {
    const kept = budgets.filter((b) => Number(b.spent) <= Number(b.amount)).length;
    components.push({ key: 'budget_adherence', label: 'Budget adherence', weight: 25, score: round((kept / budgets.length) * 100),
      value: `${kept}/${budgets.length} kept`, detail: 'Category budgets kept within their limit over the last 3 full months.' });
  } else {
    components.push({ key: 'budget_adherence', label: 'Budget adherence', weight: 25, score: null, value: '—', detail: 'Set category budgets to include this in your score.' });
  }

  // 3. Debt-to-income (20%): EMIs / income; <=10% -> 100, >=50% -> 0
  const [{ emis }] = await query("SELECT COALESCE(SUM(emi_amount), 0) AS emis FROM loans WHERE user_id = ? AND status = 'active'", [userId]);
  const emi = Number(emis);
  if (avgIncome > 0 || emi > 0) {
    const dti = avgIncome > 0 ? emi / avgIncome : 1;
    components.push({ key: 'debt_to_income', label: 'Debt-to-income', weight: 20, score: round(100 - linear(dti, 0.1, 0.5)),
      value: `${round(dti * 100, 1)}%`, detail: 'Monthly EMIs as a share of average monthly income. 10% or less scores full marks; 50% or more scores zero.' });
  } else {
    components.push({ key: 'debt_to_income', label: 'Debt-to-income', weight: 20, score: null, value: '—', detail: 'No income or loans recorded yet.' });
  }

  // 4. Emergency fund (15%): savings balance / avg monthly expense; >=6 months -> 100
  const [{ savings }] = await query(
    `SELECT COALESCE(SUM(v.current_balance), 0) AS savings FROM v_account_balances v
       JOIN accounts a ON a.id = v.account_id WHERE v.user_id = ? AND v.is_savings = 1 AND a.is_archived = 0`, [userId]);
  if (avgExpense > 0) {
    const monthsCovered = Number(savings) / avgExpense;
    components.push({ key: 'emergency_fund', label: 'Emergency fund', weight: 15, score: round(linear(monthsCovered, 0, 6)),
      value: `${round(Math.max(0, monthsCovered), 1)} months`, detail: 'Savings-account balance divided by average monthly spending. Six months or more scores full marks.' });
  } else {
    components.push({ key: 'emergency_fund', label: 'Emergency fund', weight: 15, score: null, value: '—', detail: 'Record some expenses to measure this.' });
  }

  // 5. Tracking consistency (10%): days with >=1 transaction in last 90 days; 60%+ of days -> 100
  const start90 = addDays(today, -89);
  const [{ days }] = await query(
    'SELECT COUNT(DISTINCT txn_date) AS days FROM transactions WHERE user_id = ? AND txn_date BETWEEN ? AND ?', [userId, start90, today]);
  components.push({ key: 'consistency', label: 'Tracking consistency', weight: 10, score: round(linear(days / 90, 0, 0.6)),
    value: `${days} of 90 days`, detail: 'Days with at least one entry in the last 90 days. Logging on 60% of days scores full marks.' });

  const scored = components.filter((c) => c.score !== null);
  const totalWeight = scored.reduce((s, c) => s + c.weight, 0);
  const score = totalWeight ? round(scored.reduce((s, c) => s + c.score * c.weight, 0) / totalWeight) : null;
  const band = score === null ? 'Not enough data' : score >= 70 ? 'Good' : score >= 40 ? 'Fair' : 'Needs Attention';

  return { score, band, components, period: { from, to: addDays(to, -1) } };
}

// ------------------------------------------------------- unusual spending

function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Flags expenses in the last 90 days that are unusually large for their
 * category. Each transaction is compared with the category's *other*
 * expenses in the window (leave-one-out), so an outlier cannot inflate its
 * own baseline. ≥30 points: mean + 2σ. 5–29 points: Q3 + 1.5×IQR.
 * Scheduled (recurring) postings are excluded.
 */
export async function unusualSpending(userId, today = todayISO()) {
  const rows = await query(
    `SELECT t.id, t.amount, t.txn_date, t.description, t.category_id, c.name AS category_name, c.color AS category_color, c.icon AS category_icon
       FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.type = 'expense' AND t.recurring_rule_id IS NULL AND t.txn_date BETWEEN ? AND ?
      ORDER BY t.txn_date`, [userId, addDays(today, -89), today]);

  const byCat = new Map();
  for (const r of rows) {
    if (!byCat.has(r.category_id)) byCat.set(r.category_id, []);
    byCat.get(r.category_id).push(r);
  }

  const flagged = [];
  for (const list of byCat.values()) {
    if (list.length < 6) continue; // need at least 5 *other* points
    for (const t of list) {
      const others = list.filter((o) => o.id !== t.id).map((o) => Number(o.amount)).sort((a, b) => a - b);
      const amount = Number(t.amount);
      let threshold; let method;
      if (others.length >= 30) {
        const mean = others.reduce((s, v) => s + v, 0) / others.length;
        const sd = Math.sqrt(others.reduce((s, v) => s + (v - mean) ** 2, 0) / (others.length - 1));
        threshold = mean + 2 * sd; method = 'mean + 2σ';
      } else {
        const q1 = quantile(others, 0.25); const q3 = quantile(others, 0.75);
        threshold = q3 + 1.5 * (q3 - q1); method = 'Q3 + 1.5×IQR';
      }
      if (amount > threshold) {
        const typical = quantile(others, 0.5);
        flagged.push({
          ...t, threshold: money(threshold), typical: money(typical), method,
          times_typical: round(amount / (typical || 1), 1), sample_size: others.length,
        });
      }
    }
  }
  return flagged.sort((a, b) => b.txn_date.localeCompare(a.txn_date));
}

// ---------------------------------------------------------------- forecast

function regressionNext(values) {
  const n = values.length;
  const xs = values.map((_, i) => i);
  const mx = (n - 1) / 2;
  const my = values.reduce((s, v) => s + v, 0) / n;
  const sxy = xs.reduce((s, x, i) => s + (x - mx) * (values[i] - my), 0);
  const sxx = xs.reduce((s, x) => s + (x - mx) ** 2, 0);
  const slope = sxx ? sxy / sxx : 0;
  return { value: my + slope * (n - mx), slope };
}

function weightedAverage(last3) { // oldest..newest, weights 1,2,3
  const w = [1, 2, 3];
  return last3.reduce((s, v, i) => s + v * w[i], 0) / 6;
}

/**
 * Forecast of total spending for the current month. Uses all full months of
 * history: <3 months -> none; 3–5 -> weighted moving average (3,2,1, newest
 * heaviest); 6+ -> least-squares linear regression. Always an estimate.
 */
export async function spendingForecast(userId, today = todayISO()) {
  const current = monthStart(today);
  const history = await monthlySummary(userId, '1970-01-01', current);
  // Only count months from the first month with data, filling gaps with 0.
  const months = [];
  if (history.length) {
    for (let m = history[0].month; m < current; m = addMonths(m, 1)) {
      const row = history.find((h) => h.month === m);
      months.push({ month: m, expense: row ? Number(row.expense) : 0, income: row ? Number(row.income) : 0 });
    }
  }
  const m = months.length;
  const [{ spent }] = await query(
    "SELECT COALESCE(SUM(amount), 0) AS spent FROM transactions WHERE user_id = ? AND type = 'expense' AND txn_date BETWEEN ? AND ?",
    [userId, current, today]);

  const base = { month: current, months_of_history: m, month_to_date: money(Number(spent)), label: 'Estimate' };
  if (m < 3) return { ...base, method: null, estimate: null, message: 'Not enough data yet — at least 3 full months are needed for a forecast.' };

  let estimate; let method; let trend = 0;
  if (m <= 5) {
    estimate = weightedAverage(months.slice(-3).map((x) => x.expense));
    method = 'Weighted moving average of the last 3 months';
  } else {
    const r = regressionNext(months.map((x) => x.expense));
    estimate = Math.max(0, r.value); trend = r.slope;
    method = `Linear trend over ${m} months`;
  }

  const daysInMonth = Number(monthEnd(current).slice(8));
  const elapsed = diffDays(current, today) + 1;
  const paceProjection = elapsed > 0 ? (Number(spent) / elapsed) * daysInMonth : 0;

  // Per-category estimate (weighted average of the last 3 months) for the top categories.
  const cats = await query(
    `SELECT c.id, c.name, c.color, DATE_FORMAT(t.txn_date, '%Y-%m-01') AS month, SUM(t.amount) AS total
       FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.type = 'expense' AND t.txn_date >= ? AND t.txn_date < ?
      GROUP BY c.id, c.name, c.color, month`, [userId, addMonths(current, -3), current]);
  const last3 = [addMonths(current, -3), addMonths(current, -2), addMonths(current, -1)];
  const catMap = new Map();
  for (const r of cats) {
    if (!catMap.has(r.id)) catMap.set(r.id, { id: r.id, name: r.name, color: r.color, totals: [0, 0, 0] });
    catMap.get(r.id).totals[last3.indexOf(r.month)] = Number(r.total);
  }
  const byCategory = [...catMap.values()]
    .map((c) => ({ id: c.id, name: c.name, color: c.color, estimate: money(weightedAverage(c.totals)) }))
    .sort((a, b) => Number(b.estimate) - Number(a.estimate)).slice(0, 8);

  return {
    ...base,
    method,
    estimate: money(estimate),
    trend_per_month: money(trend),
    pace_projection: money(paceProjection),
    history: months.map((x) => ({ month: x.month, expense: money(x.expense), income: money(x.income) })),
    by_category: byCategory,
  };
}

// ---------------------------------------------------- category comparison

export async function categoryComparison(userId, today = todayISO()) {
  const current = monthStart(today);
  const prev = addMonths(current, -1);
  const from = addMonths(current, -3);
  const rows = await query(
    `SELECT c.id, c.name, c.color, c.icon,
            SUM(CASE WHEN t.txn_date >= ? THEN t.amount ELSE 0 END) AS this_month,
            SUM(CASE WHEN t.txn_date >= ? AND t.txn_date < ? THEN t.amount ELSE 0 END) AS last_month,
            SUM(CASE WHEN t.txn_date < ? THEN t.amount ELSE 0 END) / 3 AS avg_3m
       FROM transactions t JOIN categories c ON c.id = t.category_id
      WHERE t.user_id = ? AND t.type = 'expense' AND t.txn_date >= ? AND t.txn_date <= ?
      GROUP BY c.id, c.name, c.color, c.icon
      ORDER BY this_month DESC, avg_3m DESC`,
    [current, prev, current, current, userId, from, today]);
  return rows.map((r) => {
    const avg = Number(r.avg_3m);
    const change = avg > 0 ? round(((Number(r.this_month) - avg) / avg) * 100, 1) : null;
    return { ...r, avg_3m: money(avg), change_vs_avg_percent: change };
  });
}

/** Short plain-language observations derived from the numbers above. */
export function buildTips(health, anomalies, forecast, comparison) {
  const tips = [];
  const comp = Object.fromEntries(health.components.map((c) => [c.key, c]));
  if (comp.savings_rate?.score !== null && comp.savings_rate.score < 50) tips.push('Your savings rate is below 10%. Reviewing your largest expense categories could free up money to save.');
  if (comp.emergency_fund?.score !== null && comp.emergency_fund.score < 50) tips.push('Your emergency fund covers less than 3 months of spending. Many people aim for 3–6 months.');
  if (comp.debt_to_income?.score !== null && comp.debt_to_income.score < 50) tips.push('EMIs take a large share of your income. Prepaying the highest-interest loan reduces total interest.');
  if (comp.budget_adherence?.score === null) tips.push('Set monthly category budgets to get alerts before you overspend.');
  if (anomalies.length) tips.push(`${anomalies.length} unusually large expense${anomalies.length > 1 ? 's were' : ' was'} found in the last 90 days. Check they were expected.`);
  const rising = comparison.filter((c) => c.change_vs_avg_percent !== null && c.change_vs_avg_percent > 25 && Number(c.this_month) > 1000);
  if (rising.length) tips.push(`Spending on ${rising.slice(0, 2).map((c) => c.name).join(' and ')} is well above your 3-month average this month.`);
  if (forecast.estimate && Number(forecast.pace_projection) > Number(forecast.estimate) * 1.15) {
    tips.push('At your current pace this month, spending may end above the forecast.');
  }
  if (!tips.length) tips.push('Your finances look steady. Keep tracking regularly to keep these insights accurate.');
  return tips;
}
