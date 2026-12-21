import { useState } from 'react';
import { Plus, Pencil, Trash2, Repeat, Play, Pause, CalendarClock, Zap, RefreshCw, Bell, Landmark } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { Input, MoneyInput, Select, Segmented, Toggle } from '../components/ui/Form.jsx';
import { CategoryIcon } from '../components/ui/CategoryIcon.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { recurringApi, subscriptionApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { useLookups } from '../hooks/useLookups.js';
import { cleanAmount, currencySymbol, formatDate, isAmount, todayISO, titleCase } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const CYCLES = ['weekly', 'monthly', 'quarterly', 'yearly'];
const FREQS = ['daily', 'weekly', 'monthly', 'yearly'];

function SubscriptionForm({ open, onClose, sub, accounts, categories, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setF(sub ? { name: sub.name, amount: sub.amount, billing_cycle: sub.billing_cycle, next_billing_date: sub.next_billing_date, reminder_days_before: String(sub.reminder_days_before),
        account_id: sub.account_id ? String(sub.account_id) : '', category_id: sub.category_id ? String(sub.category_id) : '', auto_post: sub.auto_post }
        : { name: '', amount: '', billing_cycle: 'monthly', next_billing_date: todayISO(), reminder_days_before: '3', account_id: '', category_id: '', auto_post: true });
    }
  }
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.name.trim()) errs.name = 'Name the subscription';
    if (!isAmount(f.amount)) errs.amount = 'Enter an amount';
    if (!f.next_billing_date) errs.next_billing_date = 'Choose a date';
    if (f.auto_post && !f.account_id) errs.account_id = 'Choose the account it is charged to';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = { name: f.name.trim(), amount: cleanAmount(f.amount), billing_cycle: f.billing_cycle, next_billing_date: f.next_billing_date,
      reminder_days_before: Number(f.reminder_days_before) || 0, account_id: f.account_id ? Number(f.account_id) : null,
      category_id: f.category_id ? Number(f.category_id) : null, auto_post: f.auto_post };
    try {
      if (sub) await subscriptionApi.update(sub.id, body); else await subscriptionApi.create(body);
      toast.success(sub ? 'Subscription updated' : 'Subscription added');
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={sub ? 'Edit subscription' : 'Add subscription'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="sub-form" loading={busy}>Save</Button></>}>
      <form id="sub-form" onSubmit={submit} noValidate className="space-y-4">
        <Input label="Name" value={f.name ?? ''} onChange={set('name')} error={errors.name} maxLength={100} placeholder="e.g. Netflix" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Amount" value={f.amount ?? ''} onChange={set('amount')} error={errors.amount} currencySymbol={currencySymbol(user?.currency)} />
          <Select label="Billing cycle" value={f.billing_cycle ?? 'monthly'} onChange={set('billing_cycle')}>{CYCLES.map((c) => <option key={c} value={c}>{titleCase(c)}</option>)}</Select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Next billing date" type="date" value={f.next_billing_date ?? ''} onChange={set('next_billing_date')} error={errors.next_billing_date} />
          <Input label="Remind me (days before)" type="number" min={0} max={30} value={f.reminder_days_before ?? ''} onChange={set('reminder_days_before')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Charged to" optional value={f.account_id ?? ''} onChange={set('account_id')} error={errors.account_id}>
            <option value="">Not set</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select label="Category" optional value={f.category_id ?? ''} onChange={set('category_id')}>
            <option value="">Subscriptions</option>{categories.filter((c) => c.type === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
        </div>
        <Toggle label="Record payments automatically" description="Adds the expense on each billing date. Turn off for reminders only."
          checked={!!f.auto_post} onChange={(v) => setF((x) => ({ ...x, auto_post: v }))} />
      </form>
    </Modal>
  );
}

function RuleForm({ open, onClose, rule, accounts, categories, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [f, setF] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setF(rule ? { type: rule.type, description: rule.description, amount: rule.amount, account_id: String(rule.account_id), category_id: rule.category_id ? String(rule.category_id) : '',
        frequency: rule.frequency, interval_count: String(rule.interval_count), start_date: rule.start_date, end_date: rule.end_date ?? '', next_run_date: rule.next_run_date, auto_post: rule.auto_post }
        : { type: 'expense', description: '', amount: '', account_id: accounts[0] ? String(accounts[0].id) : '', category_id: '', frequency: 'monthly', interval_count: '1', start_date: todayISO(), end_date: '', auto_post: true });
    }
  }
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.description.trim()) errs.description = 'Describe it (e.g. Salary, Rent)';
    if (!isAmount(f.amount)) errs.amount = 'Enter an amount';
    if (!f.account_id) errs.account_id = 'Choose an account';
    if (!f.category_id) errs.category_id = 'Choose a category';
    if (f.end_date && f.end_date < f.start_date) errs.end_date = 'Must be after the start date';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = { type: f.type, description: f.description.trim(), amount: cleanAmount(f.amount), account_id: Number(f.account_id), category_id: Number(f.category_id),
      frequency: f.frequency, interval_count: Number(f.interval_count) || 1, end_date: f.end_date || null, auto_post: f.auto_post };
    try {
      if (rule) await recurringApi.update(rule.id, { ...body, next_run_date: f.next_run_date });
      else await recurringApi.create({ ...body, start_date: f.start_date });
      toast.success(rule ? 'Schedule updated' : 'Schedule created — anything already due has been posted');
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={rule ? 'Edit schedule' : 'New recurring transaction'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="rule-form" loading={busy}>Save</Button></>}>
      <form id="rule-form" onSubmit={submit} noValidate className="space-y-4">
        <Segmented label="Type" value={f.type} onChange={(type) => setF((x) => ({ ...x, type, category_id: '' }))}
          options={[{ value: 'expense', label: 'Expense', activeClass: 'text-rose-600 dark:text-rose-400' }, { value: 'income', label: 'Income', activeClass: 'text-emerald-600 dark:text-emerald-400' }]} />
        <Input label="Description" value={f.description ?? ''} onChange={set('description')} error={errors.description} maxLength={160} placeholder={f.type === 'income' ? 'e.g. Salary' : 'e.g. House rent'} autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Amount" value={f.amount ?? ''} onChange={set('amount')} error={errors.amount} currencySymbol={currencySymbol(user?.currency)} />
          <Select label="Account" value={f.account_id ?? ''} onChange={set('account_id')} error={errors.account_id}>
            <option value="">Select</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <Select label="Category" value={f.category_id ?? ''} onChange={set('category_id')} error={errors.category_id}>
          <option value="">Select</option>{categories.filter((c) => c.type === f.type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Repeats" value={f.frequency ?? 'monthly'} onChange={set('frequency')}>{FREQS.map((x) => <option key={x} value={x}>{titleCase(x)}</option>)}</Select>
          <Input label="Every" type="number" min={1} max={12} value={f.interval_count ?? '1'} onChange={set('interval_count')} hint={`e.g. 2 = every 2 ${f.frequency === 'daily' ? 'days' : f.frequency?.replace('ly', 's')}`} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {rule ? <Input label="Next date" type="date" value={f.next_run_date ?? ''} onChange={set('next_run_date')} />
            : <Input label="First date" type="date" value={f.start_date ?? ''} onChange={set('start_date')} hint="Past dates are posted straight away" />}
          <Input label="End date" optional type="date" value={f.end_date ?? ''} onChange={set('end_date')} error={errors.end_date} />
        </div>
        <Toggle label="Post automatically" description="Off = you get a reminder notification instead." checked={!!f.auto_post} onChange={(v) => setF((x) => ({ ...x, auto_post: v }))} />
      </form>
    </Modal>
  );
}

export default function RecurringPage() {
  const money = useMoney();
  const toast = useToast();
  const [tab, setTab] = useState('subscriptions');
  const subs = useApi(() => subscriptionApi.list(), []);
  const rules = useApi(() => recurringApi.list(), []);
  const upcoming = useApi(() => recurringApi.upcoming(60), []);
  const { accounts, categories } = useLookups();
  const [editSub, setEditSub] = useState(null);
  const [editRule, setEditRule] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [running, setRunning] = useState(false);

  const reloadAll = () => { subs.reload(); rules.reload(); upcoming.reload(); };
  if (!subs.data && subs.loading) return <PageLoader />;
  if (!subs.data && subs.error) return <ErrorState error={subs.error} onRetry={reloadAll} />;

  const runNow = async () => {
    setRunning(true);
    try { const r = await recurringApi.run(); toast.success(r.posted ? `Posted ${r.posted} due transaction${r.posted === 1 ? '' : 's'}` : 'Everything is up to date'); reloadAll(); window.dispatchEvent(new CustomEvent('notifications:changed')); }
    catch (err) { toast.error(err.message); } finally { setRunning(false); }
  };
  const setSubStatus = async (s, status) => {
    try { await subscriptionApi.update(s.id, { status }); toast.success(status === 'active' ? 'Resumed' : status === 'paused' ? 'Paused' : 'Cancelled'); reloadAll(); }
    catch (err) { toast.error(err.message); }
  };
  const toggleRule = async (r) => {
    try { await recurringApi.update(r.id, { is_active: !r.is_active }); reloadAll(); } catch (err) { toast.error(err.message); }
  };

  const t = subs.data.totals;
  return (
    <>
      <PageHeader title="Recurring" description="Subscriptions, salary, rent and other schedules — posted automatically when due."
        actions={(
          <>
            <Button variant="secondary" icon={RefreshCw} loading={running} onClick={runNow}>Run due now</Button>
            <Button icon={Plus} onClick={() => (tab === 'schedules' ? setEditRule({}) : setEditSub({}))} disabled={!accounts.length && tab === 'schedules'}>
              {tab === 'schedules' ? 'New schedule' : 'Add subscription'}
            </Button>
          </>
        )} />

      <div className="grid gap-5 sm:grid-cols-3">
        <StatCard label="Subscriptions / month" value={t.monthly} format={money} icon={Repeat} hint={`${t.active} active`} />
        <StatCard label="Subscriptions / year" value={t.yearly} format={money} icon={CalendarClock} tone="expense" delay={0.05} />
        <StatCard label="Due in next 60 days" value={((upcoming.data ?? []).filter((u) => u.type === 'expense').reduce((s, u) => s + Math.round(Number(u.amount) * 100), 0) / 100).toFixed(2)} format={money} icon={Bell} tone="accent" delay={0.1} hint="Scheduled expenses" />
      </div>

      <div role="tablist" aria-label="Recurring views" className="mt-6 flex gap-1 border-b border-slate-200 dark:border-white/10">
        {[['subscriptions', 'Subscriptions'], ['schedules', 'Schedules'], ['upcoming', 'Upcoming']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={cn('-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition', tab === k ? 'border-brand-600 text-brand-700 dark:border-accent-400 dark:text-white' : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white')}>
            {l}
          </button>
        ))}
      </div>

      <div className="mt-5" role="tabpanel">
        {tab === 'subscriptions' && (subs.data.subscriptions.length === 0 ? (
          <Card><EmptyState icon={Repeat} title="No subscriptions" message="Track streaming, gym, cloud storage and other services." action={<Button icon={Plus} onClick={() => setEditSub({})}>Add subscription</Button>} /></Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {subs.data.subscriptions.map((s, i) => (
              <Card key={s.id} delay={i * 0.03} className={cn('p-4', s.status !== 'active' && 'opacity-70')}>
                <div className="flex items-start gap-3">
                  <CategoryIcon icon={s.category_icon ?? 'repeat'} color={s.category_color ?? '#8B5CF6'} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-slate-900 dark:text-white">{s.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{money(s.amount)} / {s.billing_cycle.replace('ly', '')}{s.account_name ? ` · ${s.account_name}` : ''}</p>
                  </div>
                  <Badge tone={s.status === 'active' ? 'success' : s.status === 'paused' ? 'warning' : 'neutral'}>{titleCase(s.status)}</Badge>
                </div>
                {s.status === 'active' && (
                  <p className={cn('mt-3 text-xs', s.days_until <= s.reminder_days_before ? 'font-medium text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-400')}>
                    {s.days_until === 0 ? 'Renews today' : s.days_until > 0 ? `Renews in ${s.days_until} day${s.days_until === 1 ? '' : 's'}` : 'Renewal date passed'} · {formatDate(s.next_billing_date)}
                    {s.auto_post && <span className="ml-1.5 inline-flex items-center gap-0.5 text-brand-600 dark:text-brand-300"><Zap className="size-3" aria-hidden="true" />auto</span>}
                  </p>
                )}
                <div className="mt-3 flex items-center gap-1 border-t border-slate-100 pt-2.5 dark:border-white/[0.06]">
                  <span className="mr-auto text-xs text-slate-500 dark:text-slate-400">≈ {money(s.monthly_cost)}/mo</span>
                  {s.status === 'active'
                    ? <Button variant="ghost" size="icon-sm" onClick={() => setSubStatus(s, 'paused')} aria-label={`Pause ${s.name}`} title="Pause"><Pause className="size-4" aria-hidden="true" /></Button>
                    : <Button variant="ghost" size="icon-sm" onClick={() => setSubStatus(s, 'active')} aria-label={`Resume ${s.name}`} title="Resume"><Play className="size-4" aria-hidden="true" /></Button>}
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditSub(s)} aria-label={`Edit ${s.name}`}><Pencil className="size-4" aria-hidden="true" /></Button>
                  <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting({ kind: 'sub', item: s })} aria-label={`Delete ${s.name}`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
              </Card>
            ))}
          </div>
        ))}

        {tab === 'schedules' && (
          <Card>
            {!rules.data ? <p className="p-5 text-sm text-slate-500">Loading…</p> : rules.data.length === 0 ? (
              <EmptyState icon={CalendarClock} title="No schedules" message="Add your salary, rent or SIP so they're recorded automatically." action={<Button icon={Plus} onClick={() => setEditRule({})}>New schedule</Button>} />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {rules.data.map((r) => (
                  <li key={r.id} className={cn('flex flex-wrap items-center gap-3 px-5 py-3.5', !r.is_active && 'opacity-60')}>
                    <CategoryIcon icon={r.category_icon} color={r.category_color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 truncate text-sm font-medium text-slate-800 dark:text-slate-100">
                        {r.description}
                        {r.managed_by && <Badge tone="brand">{r.managed_by === 'loan' ? <><Landmark className="size-3" aria-hidden="true" />Loan</> : <><Repeat className="size-3" aria-hidden="true" />Subscription</>}</Badge>}
                        {!r.auto_post && <Badge>Reminder only</Badge>}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {r.interval_count > 1 ? `Every ${r.interval_count} ${r.frequency.replace('ly', 's').replace('dais', 'days')}` : titleCase(r.frequency)} · {r.account_name} · {r.is_active ? `next ${formatDate(r.next_run_date)}` : 'paused'} · posted {r.posted_count}×
                      </p>
                    </div>
                    <p className={cn('text-sm font-semibold tabular-nums', r.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>{r.type === 'income' ? '+' : '−'}{money(r.amount)}</p>
                    {!r.managed_by && (
                      <div className="flex gap-0.5">
                        <Button variant="ghost" size="icon-sm" onClick={() => toggleRule(r)} aria-label={r.is_active ? `Pause ${r.description}` : `Resume ${r.description}`}>
                          {r.is_active ? <Pause className="size-4" aria-hidden="true" /> : <Play className="size-4" aria-hidden="true" />}
                        </Button>
                        <Button variant="ghost" size="icon-sm" onClick={() => setEditRule(r)} aria-label={`Edit ${r.description}`}><Pencil className="size-4" aria-hidden="true" /></Button>
                        <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting({ kind: 'rule', item: r })} aria-label={`Delete ${r.description}`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}

        {tab === 'upcoming' && (
          <Card>
            {!upcoming.data ? <p className="p-5 text-sm text-slate-500">Loading…</p> : upcoming.data.length === 0 ? (
              <EmptyState icon={CalendarClock} title="Nothing scheduled" message="No payments due in the next 60 days." />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                {upcoming.data.map((u, i) => (
                  <li key={`${u.title}-${u.date}-${i}`} className="flex items-center gap-3 px-5 py-3">
                    <div className="w-12 shrink-0 text-center">
                      <p className="text-[10px] font-semibold uppercase text-slate-400">{formatDate(u.date, { month: 'short' })}</p>
                      <p className="text-lg font-semibold leading-tight text-slate-800 dark:text-slate-100">{formatDate(u.date, { day: 'numeric' })}</p>
                    </div>
                    <CategoryIcon icon={u.category_icon} color={u.category_color} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm text-slate-800 dark:text-slate-100">{u.title}</p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{u.kind === 'emi' ? 'Loan EMI' : u.kind === 'subscription' ? 'Subscription' : 'Recurring'} · {u.auto_post ? 'posts automatically' : 'reminder'}</p>
                    </div>
                    <p className={cn('text-sm font-semibold tabular-nums', u.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>{u.type === 'income' ? '+' : '−'}{money(u.amount)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        )}
      </div>

      <SubscriptionForm open={!!editSub} onClose={() => setEditSub(null)} sub={editSub?.id ? editSub : null} accounts={accounts} categories={categories} onSaved={reloadAll} />
      <RuleForm open={!!editRule} onClose={() => setEditRule(null)} rule={editRule?.id ? editRule : null} accounts={accounts} categories={categories} onSaved={reloadAll} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title={deleting?.kind === 'sub' ? 'Delete subscription?' : 'Delete schedule?'}
        message={`"${deleting?.item.name ?? deleting?.item.description}" will stop. Transactions already posted are kept.`}
        onConfirm={async () => {
          if (deleting.kind === 'sub') await subscriptionApi.remove(deleting.item.id); else await recurringApi.remove(deleting.item.id);
          toast.success('Deleted'); reloadAll();
        }} />
    </>
  );
}
