import { useState } from 'react';
import { Plus, Pencil, Trash2, Target, PartyPopper, CalendarDays, History, Archive } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { Input, MoneyInput, Select } from '../components/ui/Form.jsx';
import { ProgressRing } from '../components/ui/Progress.jsx';
import { ICONS, ICON_NAMES } from '../components/ui/CategoryIcon.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { goalApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { useLookups } from '../hooks/useLookups.js';
import { cleanAmount, currencySymbol, formatDate, isAmount, todayISO } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const COLORS = ['#14B8A6', '#0D9488', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#F59E0B', '#F97316', '#10B981', '#0EA5E9'];
const GOAL_ICONS = ['piggy-bank', 'shield', 'palmtree', 'laptop', 'car', 'bike', 'home', 'graduation-cap', 'plane', 'gift', 'smartphone', 'baby', 'star', 'target'].filter((i) => ICON_NAMES.includes(i));

function GoalForm({ open, onClose, goal, accounts, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setForm(goal ? { name: goal.name, target_amount: goal.target_amount, target_date: goal.target_date ?? '', account_id: goal.account_id ? String(goal.account_id) : '', icon: goal.icon, color: goal.color, initial_amount: '' }
        : { name: '', target_amount: '', target_date: '', account_id: '', icon: 'piggy-bank', color: COLORS[0], initial_amount: '' });
    }
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name?.trim()) errs.name = 'Name your goal';
    if (!isAmount(form.target_amount)) errs.target_amount = 'Enter a target greater than 0';
    if (form.initial_amount && !isAmount(form.initial_amount)) errs.initial_amount = 'Enter a valid amount';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = { name: form.name.trim(), target_amount: cleanAmount(form.target_amount), target_date: form.target_date || null,
      account_id: form.account_id ? Number(form.account_id) : null, icon: form.icon, color: form.color };
    try {
      if (goal) await goalApi.update(goal.id, body);
      else await goalApi.create({ ...body, initial_amount: form.initial_amount ? cleanAmount(form.initial_amount) : undefined });
      toast.success(goal ? 'Goal updated' : 'Goal created');
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={goal ? 'Edit goal' : 'New savings goal'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="goal-form" loading={busy}>Save</Button></>}>
      <form id="goal-form" onSubmit={submit} noValidate className="space-y-4">
        <Input label="Goal name" value={form.name ?? ''} onChange={set('name')} error={errors.name} maxLength={100} placeholder="e.g. Emergency fund" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Target amount" value={form.target_amount ?? ''} onChange={set('target_amount')} error={errors.target_amount} currencySymbol={currencySymbol(user?.currency)} />
          <Input label="Target date" optional type="date" min={todayISO()} value={form.target_date ?? ''} onChange={set('target_date')} />
        </div>
        <Select label="Savings account" optional value={form.account_id ?? ''} onChange={set('account_id')}
          hint="Link an account to record real transfers when you add money.">
          <option value="">Not linked</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        {!goal && <MoneyInput label="Already saved" optional value={form.initial_amount ?? ''} onChange={set('initial_amount')} error={errors.initial_amount} currencySymbol={currencySymbol(user?.currency)} />}
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Icon & colour</legend>
          <div className="flex flex-wrap gap-1.5">
            {GOAL_ICONS.map((i) => {
              const Icon = ICONS[i];
              return (
                <button key={i} type="button" onClick={() => setForm((f) => ({ ...f, icon: i }))} aria-label={i} aria-pressed={form.icon === i}
                  className={cn('grid size-9 place-items-center rounded-lg border transition', form.icon === i ? 'border-transparent text-white' : 'border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-white/10 dark:text-slate-400 dark:hover:bg-white/5')}
                  style={form.icon === i ? { backgroundColor: form.color } : undefined}>
                  <Icon className="size-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setForm((f) => ({ ...f, color: c }))} aria-label={`Colour ${c}`} aria-pressed={form.color === c}
                className={cn('size-7 rounded-full ring-offset-2 dark:ring-offset-ink-850', form.color === c && 'ring-2 ring-slate-900 dark:ring-white')} style={{ backgroundColor: c }} />
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function ContributeForm({ goal, onClose, accounts, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({ amount: '', date: todayISO(), note: '', from: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (e) => {
    e.preventDefault();
    if (!isAmount(form.amount)) { setError('Enter an amount greater than 0'); return; }
    setBusy(true);
    try {
      const r = await goalApi.contribute(goal.id, { amount: cleanAmount(form.amount), contributed_on: form.date, note: form.note.trim() || null, from_account_id: form.from ? Number(form.from) : null });
      toast.success(r.completed ? `🎉 Goal reached: ${goal.name}!` : 'Contribution added');
      window.dispatchEvent(new CustomEvent('notifications:changed'));
      onSaved(); onClose();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!goal} onClose={onClose} title={`Add money · ${goal?.name ?? ''}`} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="contrib-form" loading={busy}>Add</Button></>}>
      <form id="contrib-form" onSubmit={submit} noValidate className="space-y-4">
        <MoneyInput label="Amount" value={form.amount} onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))} error={error} currencySymbol={currencySymbol(user?.currency)} autoFocus />
        <Input label="Date" type="date" value={form.date} onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))} />
        {goal?.account_id && (
          <Select label="Transfer from" optional value={form.from} onChange={(e) => setForm((f) => ({ ...f, from: e.target.value }))}
            hint={`Records a transfer into ${goal.account_name}. Leave empty if the money is already there.`}>
            <option value="">Don't record a transfer</option>
            {accounts.filter((a) => a.id !== goal.account_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        )}
        <Input label="Note" optional value={form.note} onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))} maxLength={160} />
      </form>
    </Modal>
  );
}

function HistoryModal({ goalId, onClose, onChanged }) {
  const money = useMoney();
  const toast = useToast();
  const { data, reload } = useApi(() => (goalId ? goalApi.get(goalId) : Promise.resolve(null)), [goalId]);
  const remove = async (c) => {
    try { await goalApi.removeContribution(goalId, c.id, !!c.transaction_id); toast.success('Contribution removed'); reload(); onChanged(); }
    catch (err) { toast.error(err.message); }
  };
  return (
    <Modal open={!!goalId} onClose={onClose} title={data ? `${data.name} · history` : 'History'}>
      {!data ? <p className="text-sm text-slate-500">Loading…</p> : data.contributions.length === 0 ? <p className="text-sm text-slate-500">No contributions yet.</p> : (
        <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
          {data.contributions.map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <div className="flex-1">
                <p className="text-sm font-medium tabular-nums text-slate-800 dark:text-slate-100">{money(c.amount)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">{formatDate(c.contributed_on)}{c.note ? ` · ${c.note}` : ''}{c.transaction_id ? ' · transfer recorded' : ''}</p>
              </div>
              <Button variant="danger-ghost" size="icon-sm" onClick={() => remove(c)} aria-label="Remove contribution"><Trash2 className="size-4" aria-hidden="true" /></Button>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
}

export default function GoalsPage() {
  const money = useMoney();
  const toast = useToast();
  const { data, loading, error, reload } = useApi(() => goalApi.list(), []);
  const { accounts } = useLookups();
  const [editing, setEditing] = useState(null);
  const [contributing, setContributing] = useState(null);
  const [history, setHistory] = useState(null);
  const [deleting, setDeleting] = useState(null);

  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;

  const totalSaved = data.filter((g) => g.status !== 'archived').reduce((s, g) => s + Number(g.saved), 0).toFixed(2);
  const totalTarget = data.filter((g) => g.status !== 'archived').reduce((s, g) => s + Number(g.target_amount), 0).toFixed(2);

  return (
    <>
      <PageHeader title="Savings goals" description={data.length ? `${money(totalSaved)} saved towards ${money(totalTarget)} across your goals.` : 'Set targets and track progress towards them.'}
        actions={<Button icon={Plus} onClick={() => setEditing({})}>New goal</Button>} />

      {data.length === 0 ? (
        <Card><EmptyState icon={Target} title="No savings goals yet" message="An emergency fund, a trip or a new laptop — set a target and watch it fill up." action={<Button icon={Plus} onClick={() => setEditing({})}>Create a goal</Button>} /></Card>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {data.map((g, i) => {
            const Icon = ICONS[g.icon] ?? Target;
            const done = g.status === 'completed';
            return (
              <Card key={g.id} delay={i * 0.04} className={cn('flex flex-col p-5', g.status === 'archived' && 'opacity-60')}>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl" style={{ backgroundColor: `${g.color}1A`, color: g.color }}><Icon className="size-5" aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">{g.name}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{g.account_name ?? 'No linked account'}</p>
                    </div>
                  </div>
                  {done ? <Badge tone="success"><PartyPopper className="size-3" aria-hidden="true" />Done</Badge>
                    : g.overdue ? <Badge tone="danger">Overdue</Badge> : g.status === 'archived' ? <Badge>Archived</Badge> : null}
                </div>
                <div className="mt-5 flex items-center gap-5">
                  <ProgressRing percent={g.percent} size={96} stroke={9} color={done ? '#4f9a7c' : g.color}>
                    <span className="text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{Math.min(100, Math.round(Number(g.percent)))}%</span>
                  </ProgressRing>
                  <dl className="min-w-0 flex-1 space-y-1.5 text-sm">
                    <div><dt className="text-xs text-slate-500 dark:text-slate-400">Saved</dt><dd className="font-semibold tabular-nums text-slate-900 dark:text-white">{money(g.saved)}</dd></div>
                    <div><dt className="text-xs text-slate-500 dark:text-slate-400">Target</dt><dd className="tabular-nums text-slate-700 dark:text-slate-200">{money(g.target_amount)}</dd></div>
                  </dl>
                </div>
                <div className="mt-4 space-y-1 text-xs text-slate-500 dark:text-slate-400">
                  {g.target_date && (
                    <p className="flex items-center gap-1.5"><CalendarDays className="size-3.5" aria-hidden="true" />
                      {formatDate(g.target_date)} · {g.days_left >= 0 ? `${g.days_left} days left` : `${Math.abs(g.days_left)} days past`}
                    </p>
                  )}
                  {!done && g.monthly_needed && <p>Save <span className="font-medium text-slate-700 dark:text-slate-200">{money(g.monthly_needed)}/month</span> to reach it on time.</p>}
                  {!done && !g.target_date && <p>{money(g.remaining)} to go.</p>}
                </div>
                <div className="mt-auto flex items-center gap-1 border-t border-slate-100 pt-3 dark:border-white/[0.06]" style={{ marginTop: '1rem' }}>
                  {g.status === 'active' && <Button size="sm" icon={Plus} onClick={() => setContributing(g)} className="mr-auto">Add money</Button>}
                  {g.status !== 'active' && <span className="mr-auto" />}
                  <Button variant="ghost" size="icon-sm" onClick={() => setHistory(g.id)} aria-label={`${g.name} history`} title="History"><History className="size-4" aria-hidden="true" /></Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditing(g)} aria-label={`Edit ${g.name}`}><Pencil className="size-4" aria-hidden="true" /></Button>
                  <Button variant="ghost" size="icon-sm" title={g.status === 'archived' ? 'Unarchive' : 'Archive'} aria-label={g.status === 'archived' ? `Unarchive ${g.name}` : `Archive ${g.name}`}
                    onClick={async () => { await goalApi.update(g.id, { status: g.status === 'archived' ? 'active' : 'archived' }); reload(); }}>
                    <Archive className="size-4" aria-hidden="true" />
                  </Button>
                  <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(g)} aria-label={`Delete ${g.name}`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <GoalForm open={!!editing} onClose={() => setEditing(null)} goal={editing?.id ? editing : null} accounts={accounts} onSaved={reload} />
      <ContributeForm goal={contributing} onClose={() => setContributing(null)} accounts={accounts} onSaved={reload} />
      <HistoryModal goalId={history} onClose={() => setHistory(null)} onChanged={reload} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete goal?"
        message={`"${deleting?.name}" and its contribution history will be deleted. Any transfers already recorded stay in your transactions.`}
        onConfirm={async () => { await goalApi.remove(deleting.id); toast.success('Goal deleted'); reload(); }} />
    </>
  );
}
