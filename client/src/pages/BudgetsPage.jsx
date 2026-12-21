import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Copy, Pencil, Trash2, ChartPie, CalendarRange, AlertTriangle } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { Input, MoneyInput, Select } from '../components/ui/Form.jsx';
import { ProgressBar, ProgressRing, toneFor } from '../components/ui/Progress.jsx';
import { CategoryIcon } from '../components/ui/CategoryIcon.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { budgetApi, categoryApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { cleanAmount, currencySymbol, currentMonth, formatMonth, isAmount, shiftMonth } from '../utils/format.js';
import { cn } from '../utils/cn.js';

function BudgetForm({ open, onClose, budget, month, categories, existing, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({ category_id: '', amount: '', alert_threshold: '80' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setForm(budget ? { category_id: String(budget.category_id ?? 'overall'), amount: budget.amount, alert_threshold: String(budget.alert_threshold) }
        : { category_id: '', amount: '', alert_threshold: '80' });
    }
  }
  const used = new Set(existing.map((b) => String(b.category_id ?? 'overall')));
  const options = categories.filter((c) => c.type === 'expense' && (!used.has(String(c.id)) || String(c.id) === form.category_id));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!budget && !form.category_id) errs.category_id = 'Choose a category';
    if (!isAmount(form.amount)) errs.amount = 'Enter an amount greater than 0';
    const t = Number(form.alert_threshold);
    if (!Number.isInteger(t) || t < 1 || t > 100) errs.alert_threshold = 'Use 1–100';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      if (budget) await budgetApi.update(budget.id, { amount: cleanAmount(form.amount), alert_threshold: t });
      else await budgetApi.create({ category_id: form.category_id === 'overall' ? null : Number(form.category_id), month, amount: cleanAmount(form.amount), alert_threshold: t });
      toast.success(budget ? 'Budget updated' : 'Budget created');
      window.dispatchEvent(new CustomEvent('notifications:changed'));
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={budget ? `Edit ${budget.category_name}` : `New budget · ${formatMonth(month)}`}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="budget-form" loading={busy}>Save</Button></>}>
      <form id="budget-form" onSubmit={submit} noValidate className="space-y-4">
        {!budget && (
          <Select label="Category" value={form.category_id} onChange={(e) => setForm((f) => ({ ...f, category_id: e.target.value }))} error={errors.category_id}>
            <option value="">Select</option>
            {!used.has('overall') && <option value="overall">Overall monthly budget (all spending)</option>}
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        )}
        <MoneyInput label="Monthly limit" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} error={errors.amount} currencySymbol={currencySymbol(user?.currency)} autoFocus />
        <Input label="Alert at (% of limit)" type="number" min={1} max={100} value={form.alert_threshold}
          onChange={(e) => setForm((f) => ({ ...f, alert_threshold: e.target.value }))} error={errors.alert_threshold}
          hint="You'll get a notification at this level and again at 100%." />
      </form>
    </Modal>
  );
}

function Planner({ month, money }) {
  const { data, loading } = useApi(() => budgetApi.planner(month), [month]);
  if (loading && !data) return <Card className="p-5"><p className="text-sm text-slate-500">Loading planner…</p></Card>;
  if (!data) return null;
  const unallocated = Number(data.unallocated);
  const rows = [
    ['Expected income', data.expected_income, `From ${data.income_source}`, 'text-emerald-600 dark:text-emerald-400'],
    ['Fixed commitments', `-${data.fixed_commitments.total}`, 'Rent, bills, EMIs, subscriptions', 'text-slate-900 dark:text-white'],
    ['Category budgets', `-${data.budgeted}`, 'Total of your category limits', 'text-slate-900 dark:text-white'],
  ];
  return (
    <Card>
      <CardHeader icon={CalendarRange} title="Monthly planner" description={formatMonth(month)} />
      <dl className="divide-y divide-slate-100 px-5 pt-2 dark:divide-white/[0.05]">
        {rows.map(([label, value, hint, cls]) => (
          <div key={label} className="flex items-center justify-between gap-3 py-3">
            <div><dt className="text-sm text-slate-700 dark:text-slate-200">{label}</dt><dd className="text-xs text-slate-500 dark:text-slate-400">{hint}</dd></div>
            <span className={cn('text-sm font-semibold tabular-nums', cls)}>{money(value)}</span>
          </div>
        ))}
        <div className="flex items-center justify-between gap-3 py-3">
          <dt className="text-sm font-semibold text-slate-900 dark:text-white">Left to plan or save</dt>
          <span className={cn('text-base font-semibold tabular-nums', unallocated < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>{money(data.unallocated)}</span>
        </div>
      </dl>
      {unallocated < 0 && (
        <p className="mx-5 mb-4 flex gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />Your plan exceeds expected income. Lower some budgets or review fixed costs.
        </p>
      )}
      <details className="border-t border-slate-100 px-5 py-3 text-sm dark:border-white/[0.06]">
        <summary className="cursor-pointer text-xs font-medium text-brand-600 dark:text-accent-400">Fixed commitments breakdown</summary>
        <ul className="mt-2 space-y-1.5 text-xs">
          {[...data.fixed_commitments.rules.map((r) => [r.title, r.amount]), ...data.fixed_commitments.loans.map((l) => [`${l.title} (EMI)`, l.amount]),
            ...data.fixed_commitments.subscriptions.map((s) => [`${s.title} (${s.billing_cycle})`, s.monthly])].map(([t, a]) => (
            <li key={t} className="flex justify-between gap-2 text-slate-600 dark:text-slate-300"><span className="truncate">{t}</span><span className="tabular-nums">{money(a)}</span></li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-slate-400">Average monthly spending over the last 3 months: {money(data.average_expense)}. If you also budget for a fixed cost's category, it is counted twice here.</p>
      </details>
    </Card>
  );
}

export default function BudgetsPage() {
  const money = useMoney();
  const toast = useToast();
  const [month, setMonth] = useState(currentMonth());
  const { data, loading, error, reload } = useApi(() => budgetApi.list(month), [month]);
  const { data: categories } = useApi(() => categoryApi.list('expense'), []);
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [copying, setCopying] = useState(false);

  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;

  const all = [...(data.overall ? [data.overall] : []), ...data.budgets];
  const copyFromPrevious = async () => {
    setCopying(true);
    try {
      const r = await budgetApi.copy({ from_month: shiftMonth(month, -1), to_month: month });
      toast.success(r.copied ? `Copied ${r.copied} budget${r.copied === 1 ? '' : 's'} from ${formatMonth(shiftMonth(month, -1))}` : 'Nothing new to copy');
      reload();
    } catch (err) { toast.error(err.message); } finally { setCopying(false); }
  };

  return (
    <>
      <PageHeader title="Budgets" description="Monthly spending limits with alerts before you overspend."
        actions={(
          <>
            <div className="flex items-center rounded-xl border border-slate-200 bg-white/60 backdrop-blur-md p-0.5 dark:border-white/10 dark:bg-white/5">
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="Previous month"><ChevronLeft className="size-4" aria-hidden="true" /></Button>
              <span className="min-w-28 px-1 text-center text-sm font-medium text-slate-700 dark:text-slate-200">{formatMonth(month)}</span>
              <Button variant="ghost" size="icon-sm" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="Next month"><ChevronRight className="size-4" aria-hidden="true" /></Button>
            </div>
            <Button icon={Plus} onClick={() => setEditing({})}>New budget</Button>
          </>
        )} />

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          {data.overall && (
            <Card className="flex flex-col items-center gap-5 p-5 sm:flex-row">
              <ProgressRing percent={data.overall.percent} size={112} stroke={10}
                color={{ ok: '#b8734f', warning: '#d4a24c', danger: '#c4594f' }[toneFor(data.overall.percent, data.overall.alert_threshold)]}>
                <div className="text-center"><p className="text-xl font-semibold tabular-nums text-slate-900 dark:text-white">{Math.round(Number(data.overall.percent))}%</p><p className="text-[11px] text-slate-500">used</p></div>
              </ProgressRing>
              <div className="flex-1 text-center sm:text-left">
                <p className="text-sm text-slate-500 dark:text-slate-400">Overall monthly budget</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{money(data.overall.spent)} <span className="text-base font-normal text-slate-400">of {money(data.overall.amount)}</span></p>
                <p className={cn('mt-1 text-sm', Number(data.overall.remaining) < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400')}>
                  {Number(data.overall.remaining) < 0 ? `${money(data.overall.remaining.replace('-', ''))} over budget` : `${money(data.overall.remaining)} left`}
                </p>
              </div>
              <div className="flex gap-1">
                <Button variant="ghost" size="icon-sm" onClick={() => setEditing(data.overall)} aria-label="Edit overall budget"><Pencil className="size-4" aria-hidden="true" /></Button>
                <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(data.overall)} aria-label="Delete overall budget"><Trash2 className="size-4" aria-hidden="true" /></Button>
              </div>
            </Card>
          )}

          <Card>
            <CardHeader icon={ChartPie} title="Category budgets"
              description={data.budgets.length ? `${money(data.totals.spent)} spent of ${money(data.totals.budgeted)} budgeted` : undefined}
              action={<Button variant="secondary" size="sm" icon={Copy} loading={copying} onClick={copyFromPrevious}>Copy last month</Button>} />
            {all.length === 0 && data.budgets.length === 0 ? (
              <EmptyState icon={ChartPie} title={`No budgets for ${formatMonth(month)}`} message="Create category limits, or copy last month's budgets in one click."
                action={<Button icon={Plus} onClick={() => setEditing({})}>Create budget</Button>} />
            ) : data.budgets.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">No category budgets yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100 px-5 pt-2 dark:divide-white/[0.05]">
                {data.budgets.map((b) => {
                  const tone = toneFor(b.percent, b.alert_threshold);
                  return (
                    <li key={b.id} className="group py-4">
                      <div className="flex items-center gap-3">
                        <CategoryIcon icon={b.category_icon} color={b.category_color} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{b.category_name}</p>
                            {tone === 'danger' && <Badge tone="danger">Over</Badge>}
                            {tone === 'warning' && <Badge tone="warning">{b.alert_threshold}%+</Badge>}
                          </div>
                          <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {money(b.spent)} of {money(b.amount)} · {Number(b.remaining) < 0 ? `${money(b.remaining.replace('-', ''))} over` : `${money(b.remaining)} left`}
                          </p>
                        </div>
                        <span className="text-sm font-semibold tabular-nums text-slate-700 dark:text-slate-200">{b.percent}%</span>
                        <div className="flex gap-0.5 opacity-70 group-hover:opacity-100 focus-within:opacity-100">
                          <Button variant="ghost" size="icon-sm" onClick={() => setEditing(b)} aria-label={`Edit ${b.category_name} budget`}><Pencil className="size-4" aria-hidden="true" /></Button>
                          <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(b)} aria-label={`Delete ${b.category_name} budget`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                        </div>
                      </div>
                      <ProgressBar percent={b.percent} tone={tone} className="mt-3" label={`${b.category_name} ${b.percent}% used`} />
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {data.unbudgeted.length > 0 && (
            <Card>
              <CardHeader title="Spending without a budget" description="Categories with expenses this month but no limit" />
              <ul className="divide-y divide-slate-100 px-5 pb-2 pt-2 dark:divide-white/[0.05]">
                {data.unbudgeted.map((c) => (
                  <li key={c.id} className="flex items-center gap-3 py-2.5">
                    <CategoryIcon icon={c.icon} color={c.color} size="sm" />
                    <span className="flex-1 text-sm text-slate-700 dark:text-slate-200">{c.name}</span>
                    <span className="text-sm tabular-nums text-slate-600 dark:text-slate-300">{money(c.spent)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <Planner month={month} money={money} />
      </div>

      <BudgetForm open={!!editing} onClose={() => setEditing(null)} budget={editing?.id ? editing : null} month={month}
        categories={categories ?? []} existing={all} onSaved={reload} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete budget?"
        message={`The ${deleting?.category_name?.toLowerCase()} for ${formatMonth(month)} will be removed. Your transactions are not affected.`}
        onConfirm={async () => { await budgetApi.remove(deleting.id); toast.success('Budget deleted'); reload(); }} />
    </>
  );
}
