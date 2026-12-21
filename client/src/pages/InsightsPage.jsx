import { Bar, BarChart, CartesianGrid, Line, ComposedChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell, ReferenceLine } from 'recharts';
import { Gauge, AlertTriangle, TrendingUp, Lightbulb, ChartColumn, ArrowUpRight, ArrowDownRight, Sparkles } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { ProgressBar, ProgressRing } from '../components/ui/Progress.jsx';
import { CategoryIcon } from '../components/ui/CategoryIcon.jsx';
import { EmptyState, ErrorState, PageLoader, Disclaimer } from '../components/ui/Feedback.jsx';
import { ChartTooltip, useChartTheme } from '../components/charts.jsx';
import { insightsApi } from '../services/financeService.js';
import { useApi, useMoney } from '../hooks/useAuth.js';
import { formatDate, formatMonth } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const scoreColor = (s) => (s === null ? '#929cad' : s >= 70 ? '#4f9a7c' : s >= 40 ? '#d4a24c' : '#c4594f');
const scoreTone = (s) => (s === null ? 'ok' : s >= 70 ? 'success' : s >= 40 ? 'warning' : 'danger');

export default function InsightsPage() {
  const money = useMoney();
  const chart = useChartTheme();
  const { data, loading, error, reload } = useApi(() => insightsApi.get(), []);
  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;

  const { health, anomalies, forecast, comparison, tips } = data;
  const history = (forecast.history ?? []).map((h) => ({ label: formatMonth(h.month, 'short'), expense: Number(h.expense), kind: 'actual' }));
  if (forecast.estimate) history.push({ label: `${formatMonth(forecast.month, 'short')} (est.)`, estimate: Number(forecast.estimate), actual: Number(forecast.month_to_date), kind: 'estimate' });
  const compData = comparison.slice(0, 8).map((c) => ({ name: c.name, this_month: Number(c.this_month), avg: Number(c.avg_3m), color: c.color }));

  return (
    <>
      <PageHeader title="Insights" description="What your recorded data says about your finances." />
      <Card className="mb-5 flex items-start gap-3 border-amber-200 bg-amber-50/60 p-4 dark:border-amber-500/20 dark:bg-amber-500/5">
        <Sparkles className="mt-0.5 size-5 shrink-0 text-amber-500" aria-hidden="true" />
        <Disclaimer className="text-amber-900 dark:text-amber-100" />
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <Card>
          <CardHeader icon={Gauge} title="Financial health score" description={`${formatDate(health.period.from, { month: 'short', year: 'numeric' })} – ${formatDate(health.period.to, { month: 'short', year: 'numeric' })}`} />
          <div className="flex flex-col items-center px-5 pb-5 pt-4">
            <ProgressRing percent={health.score ?? 0} size={160} stroke={13} color={scoreColor(health.score)} label={`Score ${health.score ?? 'not available'} out of 100`}>
              <div className="text-center"><p className="text-4xl font-semibold tabular-nums text-slate-900 dark:text-white">{health.score ?? '—'}</p><p className="text-xs text-slate-500">of 100</p></div>
            </ProgressRing>
            <Badge tone={scoreTone(health.score) === 'ok' ? 'neutral' : scoreTone(health.score)} className="mt-3 text-xs">{health.band}</Badge>
            <p className="mt-2 text-center text-xs text-slate-500 dark:text-slate-400">0–39 Needs attention · 40–69 Fair · 70–100 Good</p>
          </div>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Score breakdown" description="Each part is scored 0–100 and weighted" />
          <ul className="divide-y divide-slate-100 px-5 pb-2 pt-2 dark:divide-white/[0.05]">
            {health.components.map((c) => (
              <li key={c.key} className="py-3">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-800 dark:text-slate-100">{c.label} <span className="text-xs font-normal text-slate-400">· {c.weight}%</span></p>
                  <p className="text-sm tabular-nums text-slate-600 dark:text-slate-300"><span className="text-slate-400">{c.value}</span> · <span className="font-semibold text-slate-900 dark:text-white">{c.score ?? '—'}</span></p>
                </div>
                <ProgressBar percent={c.score ?? 0} tone={scoreTone(c.score)} className="mt-2" label={c.label} />
                <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{c.detail}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={TrendingUp} title="Spending forecast" description={forecast.method ? `${forecast.label} · ${forecast.method}` : 'Estimate'} />
          {forecast.estimate ? (
            <>
              <div className="grid grid-cols-3 gap-3 px-5 pt-4">
                {[['Forecast this month', forecast.estimate], ['Spent so far', forecast.month_to_date], ['At current pace', forecast.pace_projection]].map(([l, v]) => (
                  <div key={l} className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]"><p className="text-xs text-slate-500 dark:text-slate-400">{l}</p><p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-white">{money(v)}</p></div>
                ))}
              </div>
              <div className="h-64 px-2 pb-4 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={history} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                    <CartesianGrid vertical={false} stroke={chart.grid} />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} />
                    <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => money(v, { compact: true })} />
                    <Tooltip cursor={{ fill: chart.cursor }} content={<ChartTooltip format={(v) => money(v)} />} />
                    <Bar dataKey="expense" name="Spent" fill={chart.expense} radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Bar dataKey="estimate" name="Estimate" fill={chart.expense} fillOpacity={0.3} stroke={chart.expense} strokeDasharray="4 3" radius={[6, 6, 0, 0]} maxBarSize={32} />
                    <Line dataKey="actual" name="Spent so far" stroke={chart.brand} strokeWidth={0} dot={{ r: 5, fill: chart.brand }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </>
          ) : <EmptyState icon={TrendingUp} title="Not enough data yet" message={forecast.message} />}
        </Card>

        <Card>
          <CardHeader icon={Lightbulb} title="Observations" />
          <ul className="space-y-3 px-5 pb-5 pt-4">
            {tips.map((t) => (
              <li key={t} className="flex gap-2.5 text-sm text-slate-700 dark:text-slate-200">
                <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent-500" />{t}
              </li>
            ))}
          </ul>
          {forecast.by_category?.length > 0 && (
            <div className="border-t border-slate-100 px-5 py-4 dark:border-white/[0.06]">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Expected by category (estimate)</p>
              <ul className="space-y-1.5 text-sm">
                {forecast.by_category.slice(0, 5).map((c) => (
                  <li key={c.id} className="flex items-center gap-2"><span className="size-2 rounded-full" style={{ backgroundColor: c.color }} /><span className="flex-1 truncate text-slate-600 dark:text-slate-300">{c.name}</span><span className="tabular-nums text-slate-800 dark:text-slate-100">{money(c.estimate)}</span></li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader icon={AlertTriangle} title="Unusual spending" description="Large expenses compared with your usual amount for that category (last 90 days)" />
          {anomalies.length === 0 ? <EmptyState icon={AlertTriangle} title="Nothing unusual" message="No expense stood out from your normal pattern." /> : (
            <ul className="divide-y divide-slate-100 px-5 pb-2 pt-1 dark:divide-white/[0.05]">
              {anomalies.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-3">
                  <CategoryIcon icon={a.category_icon} color={a.category_color} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{a.description}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{a.category_name} · {formatDate(a.txn_date)} · usually {money(a.typical)} ({a.method}, {a.sample_size} pts)</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{money(a.amount)}</p>
                    <Badge tone="warning">{a.times_typical}× usual</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={ChartColumn} title="This month vs your 3-month average" description="By expense category" />
          {compData.length === 0 ? <EmptyState icon={ChartColumn} title="No expenses yet" /> : (
            <>
              <div className="h-60 px-2 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={compData} layout="vertical" margin={{ top: 0, right: 16, left: 8, bottom: 0 }} barGap={2}>
                    <CartesianGrid horizontal={false} stroke={chart.grid} />
                    <XAxis type="number" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => money(v, { compact: true })} />
                    <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={96} tick={{ fill: chart.axis, fontSize: 11 }} />
                    <Tooltip cursor={{ fill: chart.cursor }} content={<ChartTooltip format={(v) => money(v)} />} />
                    <ReferenceLine x={0} stroke={chart.grid} />
                    <Bar dataKey="avg" name="3-month avg" fill={chart.axis} fillOpacity={0.35} radius={[0, 4, 4, 0]} barSize={8} />
                    <Bar dataKey="this_month" name="This month" radius={[0, 4, 4, 0]} barSize={8}>
                      {compData.map((d) => <Cell key={d.name} fill={d.color} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <ul className="divide-y divide-slate-100 px-5 pb-2 dark:divide-white/[0.05]">
                {comparison.slice(0, 6).map((c) => (
                  <li key={c.id} className="flex items-center gap-2 py-2 text-sm">
                    <span className="size-2 rounded-full" style={{ backgroundColor: c.color }} />
                    <span className="flex-1 truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                    <span className="tabular-nums text-slate-800 dark:text-slate-100">{money(c.this_month)}</span>
                    {c.change_vs_avg_percent !== null && (
                      <span className={cn('inline-flex w-16 items-center justify-end gap-0.5 text-xs font-medium tabular-nums', c.change_vs_avg_percent > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>
                        {c.change_vs_avg_percent > 0 ? <ArrowUpRight className="size-3" aria-hidden="true" /> : <ArrowDownRight className="size-3" aria-hidden="true" />}{Math.abs(c.change_vs_avg_percent)}%
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="px-5 pb-4 text-xs text-slate-400">The current month is still in progress. <Link to="/reports" className="text-brand-600 dark:text-accent-400">See full reports</Link></p>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
