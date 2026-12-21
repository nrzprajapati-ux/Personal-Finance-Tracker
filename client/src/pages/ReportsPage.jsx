import { useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FileText, FileSpreadsheet, Download, TrendingUp, TrendingDown, PiggyBank, Receipt, CalendarRange } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input, Select, Segmented } from '../components/ui/Form.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { ChartTooltip, Legend, useChartTheme } from '../components/charts.jsx';
import { reportApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { currentMonth, formatDate, formatMonth, monthBounds, shiftMonth, todayISO } from '../utils/format.js';
import { buildReportPdf } from '../utils/pdf.js';

const PRESETS = [
  ['month', 'This month'], ['last', 'Last month'], ['3m', 'Last 3 months'], ['6m', 'Last 6 months'], ['ytd', 'Year to date'], ['custom', 'Custom'],
];

function rangeFor(preset, custom, month) {
  const cm = currentMonth();
  switch (preset) {
    case 'month': return monthBounds(month);
    case 'last': return monthBounds(shiftMonth(cm, -1));
    case '3m': return { from: monthBounds(shiftMonth(cm, -2)).from, to: todayISO() };
    case '6m': return { from: monthBounds(shiftMonth(cm, -5)).from, to: todayISO() };
    case 'ytd': return { from: `${cm.slice(0, 4)}-01-01`, to: todayISO() };
    default: return custom;
  }
}

export default function ReportsPage() {
  const money = useMoney();
  const toast = useToast();
  const { user } = useAuth();
  const chart = useChartTheme();
  const [preset, setPreset] = useState('month');
  const [month, setMonth] = useState(currentMonth());
  const [custom, setCustom] = useState({ from: monthBounds(currentMonth()).from, to: todayISO() });
  const [pdfBusy, setPdfBusy] = useState(false);
  const range = rangeFor(preset, custom, month);
  const valid = range.from && range.to && range.from <= range.to;
  const { data, loading, error, reload } = useApi(() => (valid ? reportApi.summary(range) : Promise.resolve(null)), [range.from, range.to]);
  const [year, setYear] = useState(Number(currentMonth().slice(0, 4)));
  const yearly = useApi(() => reportApi.yearly(year), [year]);

  const exportPdf = async () => {
    setPdfBusy(true);
    try {
      const { data: rows } = await reportApi.transactions(range);
      await buildReportPdf({ summary: data, rows, user, title: preset === 'month' ? `Monthly report · ${formatMonth(month)}` : 'Financial report' });
      toast.success('PDF downloaded');
    } catch (err) { toast.error(err.message || 'Could not create the PDF'); } finally { setPdfBusy(false); }
  };

  const monthOptions = Array.from({ length: 24 }, (_, i) => shiftMonth(currentMonth(), -i));
  const series = (data?.series ?? []).map((s) => ({
    label: data.range.granularity === 'day' ? formatDate(s.period, { day: 'numeric', month: 'short' }) : formatMonth(s.period, 'short'),
    income: Number(s.income), expense: Number(s.expense),
  }));

  return (
    <>
      <PageHeader title="Reports" description="Monthly and custom-range summaries, with PDF and CSV export."
        actions={data && (
          <>
            <a href={reportApi.csvUrl(range)} download><Button variant="secondary" icon={FileSpreadsheet}>CSV</Button></a>
            <Button icon={Download} loading={pdfBusy} onClick={exportPdf} disabled={!data.totals.count}>PDF</Button>
          </>
        )} />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
          <div className="overflow-x-auto lg:flex-1">
            <Segmented label="Report range" value={preset} onChange={setPreset} options={PRESETS.map(([value, label]) => ({ value, label }))} />
          </div>
          {preset === 'month' && (
            <Select label="Month" value={month} onChange={(e) => setMonth(e.target.value)} className="lg:w-48">
              {monthOptions.map((m) => <option key={m} value={m}>{formatMonth(m)}</option>)}
            </Select>
          )}
          {preset === 'custom' && (
            <div className="grid grid-cols-2 gap-3 lg:w-80">
              <Input label="From" type="date" value={custom.from} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} />
              <Input label="To" type="date" value={custom.to} min={custom.from} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} error={!valid ? 'Must be after start' : undefined} />
            </div>
          )}
        </div>
      </Card>

      {!data && loading ? <PageLoader /> : !data && error ? <ErrorState error={error} onRetry={reload} /> : !data ? null : (
        <>
          <p className="mb-3 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400"><CalendarRange className="size-4" aria-hidden="true" />{formatDate(data.range.from)} – {formatDate(data.range.to)} · {data.range.days} days</p>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Income" value={data.totals.income} format={money} icon={TrendingUp} tone="income" />
            <StatCard label="Expenses" value={data.totals.expense} format={money} icon={TrendingDown} tone="expense" delay={0.05} hint={`${money(data.totals.avg_daily_expense)}/day avg`} />
            <StatCard label="Net savings" value={data.totals.net} format={money} icon={PiggyBank} tone="accent" delay={0.1} hint={data.totals.savings_rate !== null ? `${data.totals.savings_rate}% of income` : undefined} />
            <StatCard label="Transactions" value={String(data.totals.count)} format={(v) => String(Math.round(Number(v)))} icon={Receipt} delay={0.15} hint={`${money(data.totals.transfers)} in transfers`} />
          </div>

          {data.totals.count === 0 ? <Card className="mt-5"><EmptyState icon={FileText} title="No transactions in this range" message="Choose a different period." /></Card> : (
            <>
              <div className="mt-5 grid gap-5 lg:grid-cols-3">
                <Card className="lg:col-span-2">
                  <CardHeader title="Cash flow" description={data.range.granularity === 'day' ? 'Daily' : 'Monthly'} action={<Legend items={[{ label: 'Income', color: chart.income }, { label: 'Expenses', color: chart.expense }]} />} />
                  <div className="h-72 px-2 pb-4 pt-4">
                    <ResponsiveContainer width="100%" height="100%">
                      {data.range.granularity === 'day' ? (
                        <AreaChart data={series} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke={chart.grid} />
                          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} minTickGap={20} />
                          <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => money(v, { compact: true })} />
                          <Tooltip content={<ChartTooltip format={(v) => money(v)} />} />
                          <Area type="monotone" dataKey="income" name="Income" stroke={chart.income} fill={chart.income} fillOpacity={0.12} strokeWidth={2} />
                          <Area type="monotone" dataKey="expense" name="Expenses" stroke={chart.expense} fill={chart.expense} fillOpacity={0.12} strokeWidth={2} />
                        </AreaChart>
                      ) : (
                        <BarChart data={series} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid vertical={false} stroke={chart.grid} />
                          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} />
                          <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => money(v, { compact: true })} />
                          <Tooltip cursor={{ fill: chart.cursor }} content={<ChartTooltip format={(v) => money(v)} />} />
                          <Bar dataKey="income" name="Income" fill={chart.income} radius={[6, 6, 0, 0]} maxBarSize={28} />
                          <Bar dataKey="expense" name="Expenses" fill={chart.expense} radius={[6, 6, 0, 0]} maxBarSize={28} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </Card>
                <Card>
                  <CardHeader title="Expenses by category" />
                  <div className="h-44 px-5 pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie data={data.expense_by_category.map((c) => ({ ...c, value: Number(c.total) }))} dataKey="value" nameKey="name" innerRadius="60%" outerRadius="100%" paddingAngle={2} stroke="none">
                          {data.expense_by_category.map((c) => <Cell key={c.name} fill={c.color} />)}
                        </Pie>
                        <Tooltip content={<ChartTooltip format={(v) => money(v)} />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <ul className="max-h-56 space-y-2 overflow-y-auto px-5 pb-5 pt-3">
                    {data.expense_by_category.map((c) => (
                      <li key={c.name} className="flex items-center gap-2 text-sm">
                        <span className="size-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
                        <span className="flex-1 truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                        <span className="text-xs text-slate-400">{c.percent}%</span>
                        <span className="w-24 text-right tabular-nums text-slate-900 dark:text-white">{money(c.total)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              </div>

              <div className="mt-5 grid gap-5 lg:grid-cols-2">
                <Card>
                  <CardHeader title="Largest expenses" />
                  <ul className="divide-y divide-slate-100 px-5 pb-2 pt-1 dark:divide-white/[0.05]">
                    {data.top_expenses.map((t, i) => (
                      <li key={t.id} className="flex items-center gap-3 py-2.5 text-sm">
                        <span className="w-5 text-xs text-slate-400">{i + 1}</span>
                        <div className="min-w-0 flex-1"><p className="truncate text-slate-800 dark:text-slate-100">{t.description}</p><p className="text-xs text-slate-500 dark:text-slate-400">{t.category_name ?? 'Uncategorised'} · {formatDate(t.txn_date)}</p></div>
                        <span className="font-semibold tabular-nums text-slate-900 dark:text-white">{money(t.amount)}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
                <Card>
                  <CardHeader title="By account" />
                  <div className="overflow-x-auto px-5 pb-4 pt-2">
                    <table className="w-full text-sm">
                      <thead><tr className="text-left text-xs text-slate-500 dark:text-slate-400"><th className="py-2">Account</th><th className="py-2 text-right">In</th><th className="py-2 text-right">Out</th><th className="py-2 text-right">Net</th></tr></thead>
                      <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-white/[0.05]">
                        {data.by_account.map((a) => (
                          <tr key={a.id}><td className="py-2 text-slate-700 dark:text-slate-200">{a.name}</td><td className="py-2 text-right text-emerald-600 dark:text-emerald-400">{money(a.money_in)}</td>
                            <td className="py-2 text-right text-slate-700 dark:text-slate-200">{money(a.money_out)}</td><td className="py-2 text-right font-medium text-slate-900 dark:text-white">{money(a.net)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {data.income_by_category.length > 0 && (
                    <div className="border-t border-slate-100 px-5 py-4 dark:border-white/[0.06]">
                      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Income sources</p>
                      <ul className="space-y-1.5 text-sm">
                        {data.income_by_category.map((c) => <li key={c.name} className="flex justify-between gap-2"><span className="text-slate-600 dark:text-slate-300">{c.name} <span className="text-xs text-slate-400">{c.percent}%</span></span><span className="tabular-nums text-slate-900 dark:text-white">{money(c.total)}</span></li>)}
                      </ul>
                    </div>
                  )}
                </Card>
              </div>
            </>
          )}
        </>
      )}

      <Card className="mt-5">
        <CardHeader title="Year overview" description="Month by month"
          action={(
            <select aria-label="Year" value={year} onChange={(e) => setYear(Number(e.target.value))} className="rounded-lg border border-slate-200 bg-white/60 backdrop-blur-md px-2 py-1 text-sm dark:border-white/10 dark:bg-white/5">
              {[0, 1, 2, 3].map((i) => { const y = Number(currentMonth().slice(0, 4)) - i; return <option key={y} value={y}>{y}</option>; })}
            </select>
          )} />
        {yearly.data && (
          <div className="overflow-x-auto px-5 pb-4 pt-3">
            <table className="w-full min-w-[640px] text-sm">
              <thead><tr className="text-left text-xs text-slate-500 dark:text-slate-400"><th className="py-2">Month</th><th className="py-2 text-right">Income</th><th className="py-2 text-right">Expenses</th><th className="py-2 text-right">Net</th></tr></thead>
              <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-white/[0.05]">
                {yearly.data.months.map((m) => (
                  <tr key={m.month} className={Number(m.income) === 0 && Number(m.expense) === 0 ? 'text-slate-400' : 'text-slate-700 dark:text-slate-200'}>
                    <td className="py-2">{formatMonth(m.month)}</td><td className="py-2 text-right">{money(m.income)}</td><td className="py-2 text-right">{money(m.expense)}</td>
                    <td className={`py-2 text-right font-medium ${Number(m.net) < 0 ? 'text-rose-600 dark:text-rose-400' : ''}`}>{money(m.net)}</td>
                  </tr>
                ))}
                <tr className="font-semibold text-slate-900 dark:text-white"><td className="py-2">Total</td><td className="py-2 text-right">{money(yearly.data.totals.income)}</td><td className="py-2 text-right">{money(yearly.data.totals.expense)}</td><td className="py-2 text-right">{money(yearly.data.totals.net)}</td></tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  );
}
