import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ArrowLeftRight, Pencil, Trash2, Archive, ArchiveRestore, Wallet, Landmark, Smartphone, CreditCard, Banknote, PiggyBank } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { Input, MoneyInput, Select, Toggle } from '../components/ui/Form.jsx';
import { ProgressBar } from '../components/ui/Progress.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { accountApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { cleanAmount, currencySymbol, isAmount, todayISO } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const TYPES = {
  bank: { label: 'Bank account', icon: Landmark },
  cash: { label: 'Cash', icon: Banknote },
  upi: { label: 'UPI', icon: Smartphone },
  card: { label: 'Credit card', icon: CreditCard },
  wallet: { label: 'Wallet', icon: Wallet },
};
const COLORS = ['#0EA5E9', '#3B82F6', '#6366F1', '#8B5CF6', '#EC4899', '#F43F5E', '#F97316', '#EAB308', '#10B981', '#14B8A6', '#64748B'];

function AccountForm({ open, onClose, account, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const blank = { name: '', type: 'bank', institution: '', last4: '', opening_balance: '', credit_limit: '', is_savings: false, color: COLORS[0] };
  const [form, setForm] = useState(blank);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);

  // Reset the form each time the dialog opens.
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setForm(account ? {
        name: account.name, type: account.type, institution: account.institution ?? '', last4: account.last4 ?? '',
        opening_balance: account.opening_balance, credit_limit: account.credit_limit ?? '', is_savings: account.is_savings, color: account.color,
      } : blank);
    }
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Give the account a name';
    const ob = cleanAmount(form.opening_balance);
    if (ob && !/^-?\d{1,10}(\.\d{1,2})?$/.test(ob)) errs.opening_balance = 'Enter a valid amount (max 2 decimals)';
    if (form.last4 && !/^\d{4}$/.test(form.last4)) errs.last4 = 'Enter exactly 4 digits';
    if (form.type === 'card' && form.credit_limit && !isAmount(form.credit_limit)) errs.credit_limit = 'Enter a valid limit';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = {
      name: form.name.trim(), type: form.type, institution: form.institution.trim() || null, last4: form.last4 || null,
      opening_balance: ob || '0', credit_limit: form.type === 'card' && form.credit_limit ? cleanAmount(form.credit_limit) : null,
      is_savings: form.is_savings, color: form.color,
    };
    try {
      if (account) await accountApi.update(account.id, body); else await accountApi.create(body);
      toast.success(account ? 'Account updated' : 'Account added');
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={account ? 'Edit account' : 'Add account'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="acc-form" loading={busy}>{account ? 'Save' : 'Add account'}</Button></>}>
      <form id="acc-form" onSubmit={submit} noValidate className="space-y-4">
        <Input label="Account name" value={form.name} onChange={set('name')} error={errors.name} maxLength={80} placeholder="e.g. HDFC Savings" autoFocus />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="Type" value={form.type} onChange={set('type')} error={errors.type}>
            {Object.entries(TYPES).map(([v, t]) => <option key={v} value={v}>{t.label}</option>)}
          </Select>
          <Input label="Bank / provider" optional value={form.institution} onChange={set('institution')} maxLength={80} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label={form.type === 'card' ? 'Opening balance (negative if you owe)' : 'Opening balance'} value={form.opening_balance} onChange={set('opening_balance')}
            error={errors.opening_balance} currencySymbol={currencySymbol(user?.currency)} hint="Balance before your first recorded transaction" />
          <Input label="Last 4 digits" optional inputMode="numeric" maxLength={4} value={form.last4} onChange={(e) => setForm((f) => ({ ...f, last4: e.target.value.replace(/\D/g, '') }))} error={errors.last4} />
        </div>
        {form.type === 'card' && <MoneyInput label="Credit limit" optional value={form.credit_limit} onChange={set('credit_limit')} error={errors.credit_limit} currencySymbol={currencySymbol(user?.currency)} />}
        <Toggle label="Savings account" description="Counts towards your emergency fund in the health score." checked={form.is_savings} onChange={(v) => setForm((f) => ({ ...f, is_savings: v }))} />
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => (
              <button key={c} type="button" onClick={() => setForm((f) => ({ ...f, color: c }))} aria-label={`Colour ${c}`} aria-pressed={form.color === c}
                className={cn('size-8 rounded-full ring-offset-2 transition dark:ring-offset-ink-850', form.color === c && 'ring-2 ring-slate-900 dark:ring-white')} style={{ backgroundColor: c }} />
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function TransferForm({ open, onClose, accounts, onSaved }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState({ from: '', to: '', amount: '', date: todayISO(), description: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.from) errs.from = 'Choose the source account';
    if (!form.to) errs.to = 'Choose the destination account';
    else if (form.to === form.from) errs.to = 'Choose a different account';
    if (!isAmount(form.amount)) errs.amount = 'Enter an amount greater than 0';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await accountApi.transfer({ from_account_id: Number(form.from), to_account_id: Number(form.to), amount: cleanAmount(form.amount), txn_date: form.date, description: form.description.trim() || undefined });
      toast.success('Transfer recorded');
      setForm({ from: '', to: '', amount: '', date: todayISO(), description: '' });
      onSaved(); onClose();
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title="Transfer between accounts" description="Moves money without counting as income or expense."
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="tr-form" loading={busy}>Transfer</Button></>}>
      <form id="tr-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label="From" value={form.from} onChange={set('from')} error={errors.from}>
            <option value="">Select account</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          <Select label="To" value={form.to} onChange={set('to')} error={errors.to}>
            <option value="">Select account</option>{accounts.filter((a) => String(a.id) !== form.from).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Amount" value={form.amount} onChange={set('amount')} error={errors.amount} currencySymbol={currencySymbol(user?.currency)} />
          <Input label="Date" type="date" value={form.date} onChange={set('date')} />
        </div>
        <Input label="Description" optional value={form.description} onChange={set('description')} maxLength={160} placeholder="e.g. Credit card bill payment" />
      </form>
    </Modal>
  );
}

export default function AccountsPage() {
  const money = useMoney();
  const toast = useToast();
  const [showArchived, setShowArchived] = useState(false);
  const { data, loading, error, reload } = useApi(() => accountApi.list(true), []);
  const [editing, setEditing] = useState(null);
  const [transferring, setTransferring] = useState(false);
  const [deleting, setDeleting] = useState(null);

  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;

  const active = data.accounts.filter((a) => !a.is_archived);
  const archived = data.accounts.filter((a) => a.is_archived);
  const list = showArchived ? data.accounts : active;

  const toggleArchive = async (a) => {
    try {
      await accountApi.update(a.id, { is_archived: !a.is_archived });
      toast.success(a.is_archived ? 'Account restored' : 'Account archived');
      reload();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <>
      <PageHeader title="Accounts" description="Balances are calculated from your opening balance and every transaction — they never drift."
        actions={(
          <>
            <Button variant="secondary" icon={ArrowLeftRight} onClick={() => setTransferring(true)} disabled={active.length < 2}>Transfer</Button>
            <Button icon={Plus} onClick={() => setEditing({})}>Add account</Button>
          </>
        )} />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Net worth" value={data.totals.net_worth} format={money} icon={Wallet} hint="Assets minus card balances" />
        <StatCard label="Assets" value={data.totals.assets} format={money} icon={Landmark} tone="income" delay={0.05} />
        <StatCard label="Card balance" value={data.totals.card_balance} format={money} icon={CreditCard} tone="expense" delay={0.1} hint="Negative = amount owed" />
        <StatCard label="Savings" value={data.totals.savings} format={money} icon={PiggyBank} tone="accent" delay={0.15} />
      </div>

      {archived.length > 0 && (
        <div className="mt-6 flex justify-end">
          <Toggle label={`Show archived (${archived.length})`} checked={showArchived} onChange={setShowArchived} />
        </div>
      )}

      {list.length === 0 ? (
        <Card className="mt-5"><EmptyState icon={Wallet} title="No accounts yet" message="Add the accounts you use — bank, cash, UPI, wallet or credit card." action={<Button icon={Plus} onClick={() => setEditing({})}>Add account</Button>} /></Card>
      ) : (
        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((a, i) => {
            const T = TYPES[a.type];
            const negative = Number(a.current_balance) < 0;
            const used = a.type === 'card' && a.credit_limit ? Math.min(100, (Math.abs(Math.min(0, Number(a.current_balance))) / Number(a.credit_limit)) * 100) : null;
            return (
              <Card key={a.id} delay={i * 0.04} className={cn('relative overflow-hidden p-5', a.is_archived && 'opacity-60')}>
                <div aria-hidden="true" className="absolute inset-x-0 top-0 h-1" style={{ backgroundColor: a.color }} />
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="grid size-10 place-items-center rounded-xl" style={{ backgroundColor: `${a.color}1A`, color: a.color }}><T.icon className="size-5" aria-hidden="true" /></span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-900 dark:text-white">{a.name}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{T.label}{a.institution ? ` · ${a.institution}` : ''}{a.last4 ? ` · ••${a.last4}` : ''}</p>
                    </div>
                  </div>
                  <div className="flex gap-1">
                    {a.is_savings && <Badge tone="success">Savings</Badge>}
                    {a.is_archived && <Badge>Archived</Badge>}
                  </div>
                </div>
                <p className={cn('mt-5 text-2xl font-semibold tabular-nums', negative ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-white')}>{money(a.current_balance)}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Opening {money(a.opening_balance)} · {a.txn_count} transaction{a.txn_count === 1 ? '' : 's'}</p>
                {used !== null && (
                  <div className="mt-3">
                    <ProgressBar percent={used} tone={used > 80 ? 'danger' : used > 50 ? 'warning' : 'ok'} label="Credit used" />
                    <p className="mt-1 text-[11px] text-slate-500">{used.toFixed(0)}% of {money(a.credit_limit)} limit used</p>
                  </div>
                )}
                <div className="mt-4 flex items-center gap-1 border-t border-slate-100 pt-3 dark:border-white/[0.06]">
                  <Link to={`/transactions?account_id=${a.id}`} className="mr-auto text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">View transactions</Link>
                  <Button variant="ghost" size="icon-sm" onClick={() => setEditing(a)} aria-label={`Edit ${a.name}`}><Pencil className="size-4" aria-hidden="true" /></Button>
                  <Button variant="ghost" size="icon-sm" onClick={() => toggleArchive(a)} aria-label={a.is_archived ? `Restore ${a.name}` : `Archive ${a.name}`} title={a.is_archived ? 'Restore' : 'Archive'}>
                    {a.is_archived ? <ArchiveRestore className="size-4" aria-hidden="true" /> : <Archive className="size-4" aria-hidden="true" />}
                  </Button>
                  <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(a)} aria-label={`Delete ${a.name}`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <AccountForm open={!!editing} onClose={() => setEditing(null)} account={editing?.id ? editing : null} onSaved={reload} />
      <TransferForm open={transferring} onClose={() => setTransferring(false)} accounts={active} onSaved={reload} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete account?"
        onConfirm={async () => { try { await accountApi.remove(deleting.id); toast.success('Account deleted'); reload(); } catch (err) { toast.error(err.message); } }}
        message={deleting?.txn_count ? `"${deleting?.name}" has ${deleting.txn_count} transactions, so it can't be deleted. Archive it instead to hide it while keeping your history.` : `"${deleting?.name}" will be permanently deleted.`} />
    </>
  );
}
