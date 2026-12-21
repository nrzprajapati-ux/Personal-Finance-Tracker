import { useState } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  Wallet, TrendingUp, TrendingDown, PiggyBank, Plus, ArrowRight, CalendarClock, ChevronLeft, ChevronRight, Receipt, Target, Gauge,
} from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { CategoryIcon } from '../components/ui/CategoryIcon.jsx';
import { ProgressBar, ProgressRing, toneFor } from '../components/ui/Progress.jsx';
import { EmptyState, ErrorState, PageLoader, Disclaimer } from '../components/ui/Feedback.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { TransactionForm } from '../components/TransactionForm.jsx';
import { ChartTooltip, Legend, useChartTheme } from '../components/charts.jsx';
import { dashboardApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney } from '../hooks/useAuth.js';
import { useLookups } from '../hooks/useLookups.js';
import { currentMonth, formatDate, formatMonth, shiftMonth } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const bandColor = (score) => (score === null ? '#929cad' : score >= 70 ? '#4f9a7c' : score >= 40 ? '#d4a24c' : '#c4594f');

export function TxnRow({ t, money }) {
  const transfer = t.type === 'transfer';
  return (
    <li className="flex items-center gap-3 py-3">
      <CategoryIcon icon={t.category_icon} color={t.category_color} transfer={transfer} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{t.description}</p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
          {transfer ? `${t.account_name} → ${t.to_account_name}` : `${t.category_name ?? 'Uncategorised'} · ${t.account_name}`} · {formatDate(t.txn_date, { day: 'numeric', month: 'short' })}
        </p>
      </div>
      <p className={cn('shrink-0 text-sm font-semibold tabular-nums',
        t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : t.type === 'expense' ? 'text-slate-900 dark:text-white' : 'text-slate-500')}>
        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{money(t.amount)}
      </p>
    </li>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();
  const money = useMoney();
  const chart = useChartTheme();
  const [month, setMonth] = useState(currentMonth());
  const [adding, setAdding] = useState(false);
  const { data, loading, error, reload } = useApi(() => dashboardApi.get(month), [month]);
  const lookups = useLookups();

  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;

  const s = data.summary;
  const isCurrent = month === currentMonth();
  const trend = data.trend.map((t) => ({ ...t, label: formatMonth(t.month, 'short').split(' ')[0], income: Number(t.income), expense: Number(t.expense) }));
  const donut = data.categories.slice(0, 6).map((c) => ({ ...c, value: Number(c.total) }));
  const otherTotal = data.categories.slice(6).reduce((a, c) => a + Number(c.total), 0);
  if (otherTotal > 0) donut.push({ name: 'Other', value: otherTotal, color: '#929cad', id: 'other' });
  const firstName = user.name.split(' ')[0];
  const noData = !data.accounts.length;

  return (
    <>
      <PageHeader
        eyebrow={formatDate(new Date().toISOString().slice(0, 10), { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`Hello, ${firstName}`}
        description="Here is where your money stands."
        actions={(
          <>
            <div className="flex items-center rounded-xl border border-slate-200 bg-white/60 backdrop-blur-md p-0.5 dark:border-white/10 dark:bg-white/5">
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft className="size-4" aria-hidden="true" /></Button>
              <span className="min-w-28 px-1 text-center text-sm font-medium text-slate-700 dark:text-slate-200">{formatMonth(month)}</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, 1))} disabled={isCurrent} aria-label="Next month"><ChevronRight className="size-4" aria-hidden="true" /></Button>
            </div>
            <Button icon={Plus} onClick={() => setAdding(true)} disabled={noData}>Add</Button>
          </>
        )}
      />

      {noData && (
        <Card className="mb-5 p-5">
          <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center">
            <span className="grid size-11 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400"><Wallet className="size-5" aria-hidden="true" /></span>
            <div className="flex-1">
              <p className="font-semibold text-slate-900 dark:text-white">Start by adding an account</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">Add your bank, cash, UPI or card accounts with their current balances, then record transactions.</p>
            </div>
            <Link to="/accounts"><Button icon={Plus}>Add account</Button></Link>
          </div>
        </Card>
      )}

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net worth" value={s.net_worth} format={money} icon={Wallet} hint={`Across ${data.accounts.length} account${data.accounts.length === 1 ? '' : 's'}`} />
        <StatCard label={`Income · ${formatMonth(month, 'short')}`} value={s.income} format={money} icon={TrendingUp} tone="income" change={s.income_change} hint="vs last month" delay={0.05} />
        <StatCard label={`Expenses · ${formatMonth(month, 'short')}`} value={s.expense} format={money} icon={TrendingDown} tone="expense" change={s.expense_change} invertChange hint="vs last month" delay={0.1} />
        <StatCard label="Saved this month" value={s.net} format={money} icon={PiggyBank} tone="accent" hint={s.savings_rate !== null ? `${s.savings_rate}% savings rate` : 'No income yet'} delay={0.15} />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card delay={0.1} className="lg:col-span-2">
          <CardHeader title="Income vs expenses" description="Last six months" action={<Legend items={[{ label: 'Income', color: chart.income }, { label: 'Expenses', color: chart.expense }]} />} />
          <div className="h-72 px-2 pb-4 pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trend} barGap={4} margin={{ top: 4, right: 12, left: 4, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={chart.grid} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 12 }} />
                <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 12 }} tickFormatter={(v) => money(v, { compact: true })} />
                <Tooltip cursor={{ fill: chart.cursor }} content={<ChartTooltip format={(v) => money(v)} />} />
                <Bar dataKey="income" name="Income" fill={chart.income} radius={[6, 6, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expense" name="Expenses" fill={chart.expense} radius={[6, 6, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card delay={0.15}>
          <CardHeader title="Spending by category" description={formatMonth(month)} />
          {donut.length ? (
            <div className="px-5 pb-5">
              <div className="relative mx-auto h-48 w-48">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={donut} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" paddingAngle={2} stroke="none">
                      {donut.map((d) => <Cell key={d.id ?? d.name} fill={d.color} />)}
                    </Pie>
                    <Tooltip content={<ChartTooltip format={(v) => money(v)} />} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Spent</p>
                    <p className="text-base font-semibold tabular-nums text-slate-900 dark:text-white">{money(s.expense, { compact: true })}</p>
                  </div>
                </div>
              </div>
              <ul className="mt-4 space-y-2">
                {data.categories.slice(0, 5).map((c) => (
                  <li key={c.id ?? c.name} className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 rounded-sm" style={{ backgroundColor: c.color }} />
                    <span className="flex-1 truncate text-slate-600 dark:text-slate-300">{c.name}</span>
                    <span className="text-xs text-slate-400">{c.percent}%</span>
                    <span className="w-24 text-right font-medium tabular-nums text-slate-900 dark:text-white">{money(c.total)}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <EmptyState icon={Receipt} title="No spending yet" message="Expenses for this month will appear here." />}
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card delay={0.2} className="lg:col-span-2">
          <CardHeader title="Recent transactions" action={<Link to="/transactions" className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">View all <ArrowRight className="size-3.5" aria-hidden="true" /></Link>} />
          {data.recent.length ? (
            <ul className="divide-y divide-slate-100 px-5 pb-2 dark:divide-white/[0.05]">
              {data.recent.map((t) => <TxnRow key={t.id} t={t} money={money} />)}
            </ul>
          ) : <EmptyState icon={Receipt} title="No transactions yet" message="Record your first income or expense." />}
        </Card>

        <Card delay={0.25}>
          <CardHeader icon={Gauge} title="Financial health" description="Last 3 full months" action={<Link to="/insights" className="text-xs font-medium text-brand-600 dark:text-accent-400">Details</Link>} />
          <div className="flex flex-col items-center px-5 pb-5 pt-3">
            <ProgressRing percent={data.health.score ?? 0} size={132} stroke={11} color={bandColor(data.health.score)} label={`Health score ${data.health.score ?? 'not available'}`}>
              <div className="text-center">
                <p className="text-3xl font-semibold tabular-nums text-slate-900 dark:text-white">{data.health.score ?? '—'}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">of 100</p>
              </div>
            </ProgressRing>
            <Badge tone={data.health.score === null ? 'neutral' : data.health.score >= 70 ? 'success' : data.health.score >= 40 ? 'warning' : 'danger'} className="mt-3">{data.health.band}</Badge>
            <ul className="mt-4 w-full space-y-2">
              {data.health.components.map((c) => (
                <li key={c.key} className="flex items-center gap-2 text-xs">
                  <span className="w-28 shrink-0 text-slate-500 dark:text-slate-400">{c.label}</span>
                  <ProgressBar percent={c.score ?? 0} tone={c.score === null ? 'ok' : c.score >= 70 ? 'success' : c.score >= 40 ? 'warning' : 'danger'} label={c.label} />
                  <span className="w-7 shrink-0 text-right tabular-nums text-slate-600 dark:text-slate-300">{c.score ?? '—'}</span>
                </li>
              ))}
            </ul>
            <Disclaimer className="mt-4 text-center" />
          </div>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card delay={0.3}>
          <CardHeader title="Budgets" description={formatMonth(month)} action={<Link to="/budgets" className="text-xs font-medium text-brand-600 dark:text-accent-400">Manage</Link>} />
          {data.budgets.length ? (
            <ul className="space-y-4 px-5 pb-5 pt-4">
              {data.budgets.slice(0, 5).map((b) => (
                <li key={b.id}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-sm">
                    <span className="truncate font-medium text-slate-700 dark:text-slate-200">{b.category_name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{money(b.spent, { compact: true })} / {money(b.amount, { compact: true })}</span>
                  </div>
                  <ProgressBar percent={b.percent} tone={toneFor(b.percent, b.alert_threshold)} label={`${b.category_name} ${b.percent}%`} />
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Target} title="No budgets" message="Set monthly limits to get alerts." action={<Link to="/budgets"><Button size="sm" variant="secondary">Create budget</Button></Link>} />}
        </Card>

        <Card delay={0.35}>
          <CardHeader title="Savings goals" action={<Link to="/goals" className="text-xs font-medium text-brand-600 dark:text-accent-400">All goals</Link>} />
          {data.goals.length ? (
            <ul className="grid grid-cols-2 gap-4 px-5 pb-5 pt-4">
              {data.goals.map((g) => (
                <li key={g.id} className="flex flex-col items-center text-center">
                  <ProgressRing percent={g.percent} size={76} stroke={7} color={g.color}>
                    <span className="text-sm font-semibold tabular-nums text-slate-900 dark:text-white">{Math.round(Number(g.percent))}%</span>
                  </ProgressRing>
                  <p className="mt-2 line-clamp-1 text-xs font-medium text-slate-700 dark:text-slate-200">{g.name}</p>
                  <p className="text-[11px] tabular-nums text-slate-500 dark:text-slate-400">{money(g.saved, { compact: true })} of {money(g.target_amount, { compact: true })}</p>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={PiggyBank} title="No active goals" action={<Link to="/goals"><Button size="sm" variant="secondary">Add goal</Button></Link>} />}
        </Card>

        <Card delay={0.4}>
          <CardHeader icon={CalendarClock} title="Upcoming" description="Next 30 days" action={<Link to="/subscriptions" className="text-xs font-medium text-brand-600 dark:text-accent-400">Schedules</Link>} />
          {data.upcoming.length ? (
            <ul className="divide-y divide-slate-100 px-5 pb-2 pt-1 dark:divide-white/[0.05]">
              {data.upcoming.map((u, i) => (
                <motion.li key={`${u.title}-${u.date}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 + i * 0.04 }} className="flex items-center gap-3 py-2.5">
                  <div className="w-10 shrink-0 text-center">
                    <p className="text-[10px] font-semibold uppercase text-slate-400">{formatDate(u.date, { month: 'short' })}</p>
                    <p className="text-base font-semibold leading-tight text-slate-800 dark:text-slate-100">{formatDate(u.date, { day: 'numeric' })}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-slate-700 dark:text-slate-200">{u.title}</p>
                    <p className="text-[11px] text-slate-400">{u.kind === 'emi' ? 'EMI' : u.kind === 'subscription' ? 'Subscription' : 'Scheduled'}{u.auto_post ? ' · auto' : ''}</p>
                  </div>
                  <p className={cn('text-sm font-medium tabular-nums', u.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-100')}>
                    {u.type === 'income' ? '+' : '−'}{money(u.amount)}
                  </p>
                </motion.li>
              ))}
            </ul>
          ) : <EmptyState icon={CalendarClock} title="Nothing due" message="No scheduled payments in the next 30 days." />}
        </Card>
      </div>

      <TransactionForm
        open={adding} onClose={() => setAdding(false)} onSaved={reload}
        accounts={lookups.accounts} categories={lookups.categories}
      />
    </>
  );
}
