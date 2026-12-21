import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Plus, Calculator, Landmark, Pencil, Trash2, Banknote, Zap, CalendarClock, Undo2 } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { Input, MoneyInput, Select, Toggle } from '../components/ui/Form.jsx';
import { ProgressBar } from '../components/ui/Progress.jsx';
import { StatCard } from '../components/ui/StatCard.jsx';
import { EmptyState, ErrorState, PageLoader } from '../components/ui/Feedback.jsx';
import { ChartTooltip, Legend, useChartTheme } from '../components/charts.jsx';
import { loanApi } from '../services/financeService.js';
import { useApi, useAuth, useMoney, useToast } from '../hooks/useAuth.js';
import { useLookups } from '../hooks/useLookups.js';
import { cleanAmount, currencySymbol, formatDate, isAmount, todayISO, titleCase } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const LOAN_TYPES = ['home', 'car', 'personal', 'education', 'other'];
const validRate = (r) => /^\d{1,2}(\.\d{1,2})?$/.test(String(r).trim()) && Number(r) <= 60;

function useEmiPreview(principal, rate, tenure) {
  const ok = isAmount(principal) && validRate(rate) && Number.isInteger(Number(tenure)) && Number(tenure) >= 1 && Number(tenure) <= 480;
  const key = ok ? `${cleanAmount(principal)}|${rate}|${tenure}` : '';
  return useApi(() => (ok ? loanApi.calculate({ principal: cleanAmount(principal), annual_interest_rate: String(rate).trim(), tenure_months: Number(tenure) }) : Promise.resolve(null)), [key]);
}

function CalculatorModal({ open, onClose }) {
  const money = useMoney();
  const { user } = useAuth();
  const [f, setF] = useState({ principal: '500000', rate: '9.5', tenure: '60' });
  const { data } = useEmiPreview(f.principal, f.rate, f.tenure);
  return (
    <Modal open={open} onClose={onClose} title="EMI calculator" description="EMI = P × r × (1+r)ⁿ ÷ ((1+r)ⁿ − 1)" size="lg">
      <div className="grid gap-4 sm:grid-cols-3">
        <MoneyInput label="Loan amount" value={f.principal} onChange={(e) => setF((x) => ({ ...x, principal: e.target.value }))} currencySymbol={currencySymbol(user?.currency)} />
        <Input label="Interest (% p.a.)" inputMode="decimal" value={f.rate} onChange={(e) => setF((x) => ({ ...x, rate: e.target.value }))} />
        <Input label="Tenure (months)" type="number" min={1} max={480} value={f.tenure} onChange={(e) => setF((x) => ({ ...x, tenure: e.target.value }))} />
      </div>
      {data ? (
        <>
          <div className="mt-5 grid grid-cols-3 gap-3">
            {[['Monthly EMI', data.emi], ['Total interest', data.total_interest], ['Total payment', data.total_payment]].map(([l, v]) => (
              <div key={l} className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]">
                <p className="text-xs text-slate-500 dark:text-slate-400">{l}</p>
                <p className="mt-0.5 font-semibold tabular-nums text-slate-900 dark:text-white">{money(v)}</p>
              </div>
            ))}
          </div>
          <div className="mt-4 max-h-64 overflow-y-auto rounded-xl border border-slate-100 dark:border-white/[0.06]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 dark:bg-ink-800"><tr className="text-left text-slate-500">
                <th className="px-3 py-2">Month</th><th className="px-3 py-2 text-right">Principal</th><th className="px-3 py-2 text-right">Interest</th><th className="px-3 py-2 text-right">Balance</th>
              </tr></thead>
              <tbody className="divide-y divide-slate-100 tabular-nums dark:divide-white/[0.05]">
                {data.schedule.map((r) => (
                  <tr key={r.month}><td className="px-3 py-1.5">{r.month}</td><td className="px-3 py-1.5 text-right">{money(r.principal)}</td><td className="px-3 py-1.5 text-right">{money(r.interest)}</td><td className="px-3 py-1.5 text-right">{money(r.balance)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : <p className="mt-5 text-sm text-slate-500">Enter a valid amount, a rate from 0 to 60% and a tenure of 1–480 months.</p>}
    </Modal>
  );
}

function LoanForm({ open, onClose, loan, accounts, onSaved }) {
  const toast = useToast();
  const money = useMoney();
  const { user } = useAuth();
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setForm(loan ? {
        name: loan.name, lender: loan.lender ?? '', loan_type: loan.loan_type, principal: loan.principal, annual_interest_rate: loan.annual_interest_rate,
        tenure_months: String(loan.tenure_months), start_date: loan.start_date, emi_day: String(loan.emi_day), account_id: loan.account_id ? String(loan.account_id) : '', auto_pay: loan.auto_pay, emi_amount: '',
      } : { name: '', lender: '', loan_type: 'personal', principal: '', annual_interest_rate: '', tenure_months: '', start_date: todayISO(), emi_day: '5', account_id: '', auto_pay: false, emi_amount: '' });
    }
  }
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const { data: preview } = useEmiPreview(form.principal ?? '', form.annual_interest_rate ?? '', form.tenure_months ?? '');
  const locked = loan && loan.payments_made + loan.prepayments > 0;

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!form.name.trim()) errs.name = 'Name the loan';
    if (!isAmount(form.principal)) errs.principal = 'Enter the loan amount';
    if (!validRate(form.annual_interest_rate)) errs.annual_interest_rate = 'Enter 0–60 (max 2 decimals)';
    const n = Number(form.tenure_months);
    if (!Number.isInteger(n) || n < 1 || n > 480) errs.tenure_months = '1–480 months';
    const d = Number(form.emi_day);
    if (!Number.isInteger(d) || d < 1 || d > 28) errs.emi_day = '1–28';
    if (!form.start_date) errs.start_date = 'Choose a date';
    if (form.emi_amount && !isAmount(form.emi_amount)) errs.emi_amount = 'Enter a valid EMI';
    if (form.auto_pay && !form.account_id) errs.account_id = 'Required for auto-pay';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = {
      name: form.name.trim(), lender: form.lender.trim() || null, loan_type: form.loan_type, principal: cleanAmount(form.principal),
      annual_interest_rate: String(form.annual_interest_rate).trim(), tenure_months: n, start_date: form.start_date, emi_day: d,
      account_id: form.account_id ? Number(form.account_id) : null, auto_pay: form.auto_pay, emi_amount: form.emi_amount ? cleanAmount(form.emi_amount) : undefined,
    };
    if (locked) { delete body.principal; delete body.annual_interest_rate; delete body.tenure_months; delete body.start_date; }
    try {
      if (loan) await loanApi.update(loan.id, body); else await loanApi.create(body);
      toast.success(loan ? 'Loan updated' : 'Loan added');
      onSaved(); onClose();
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };

  return (
    <Modal open={open} onClose={onClose} title={loan ? 'Edit loan' : 'Add loan'} size="lg"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="loan-form" loading={busy}>Save</Button></>}>
      <form id="loan-form" onSubmit={submit} noValidate className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Loan name" value={form.name ?? ''} onChange={set('name')} error={errors.name} maxLength={100} placeholder="e.g. Home loan" autoFocus />
          <Input label="Lender" optional value={form.lender ?? ''} onChange={set('lender')} maxLength={100} />
        </div>
        {locked && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-200">Amount, rate, tenure and start date are locked because payments have been recorded.</p>}
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Type" value={form.loan_type ?? 'other'} onChange={set('loan_type')}>{LOAN_TYPES.map((t) => <option key={t} value={t}>{titleCase(t)}</option>)}</Select>
          <MoneyInput label="Loan amount" value={form.principal ?? ''} onChange={set('principal')} error={errors.principal} disabled={locked} currencySymbol={currencySymbol(user?.currency)} />
          <Input label="Interest (% p.a.)" inputMode="decimal" value={form.annual_interest_rate ?? ''} onChange={set('annual_interest_rate')} error={errors.annual_interest_rate} disabled={locked} />
        </div>
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="Tenure (months)" type="number" min={1} max={480} value={form.tenure_months ?? ''} onChange={set('tenure_months')} error={errors.tenure_months} disabled={locked} />
          <Input label="Start (disbursal) date" type="date" value={form.start_date ?? ''} onChange={set('start_date')} error={errors.start_date} disabled={locked} />
          <Input label="EMI day of month" type="number" min={1} max={28} value={form.emi_day ?? ''} onChange={set('emi_day')} error={errors.emi_day} />
        </div>
        {preview && !locked && (
          <p className="rounded-xl bg-brand-50 p-3 text-sm text-brand-800 dark:bg-brand-500/10 dark:text-brand-200">
            Calculated EMI: <strong className="tabular-nums">{money(preview.emi)}</strong> · total interest {money(preview.total_interest)}
          </p>
        )}
        <MoneyInput label="EMI override" optional value={form.emi_amount ?? ''} onChange={set('emi_amount')} error={errors.emi_amount}
          hint={loan ? `Current EMI ${money(loan.emi_amount)}. Leave empty to keep it.` : 'Only if your lender quotes a different EMI.'} currencySymbol={currencySymbol(user?.currency)} />
        <Select label="Paid from account" optional value={form.account_id ?? ''} onChange={set('account_id')} error={errors.account_id}>
          <option value="">Not set</option>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <Toggle label="Auto-pay EMI" description="Records each EMI as an expense on its due date and updates the loan balance automatically."
          checked={!!form.auto_pay} onChange={(v) => setForm((f) => ({ ...f, auto_pay: v }))} />
      </form>
    </Modal>
  );
}

function PaymentForm({ loan, onClose, accounts, onSaved }) {
  const toast = useToast();
  const money = useMoney();
  const { user } = useAuth();
  const [f, setF] = useState({ type: 'emi', amount: '', date: todayISO(), record: true, account: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e) => {
    e.preventDefault();
    if ((f.type === 'prepayment' || f.amount) && !isAmount(f.amount)) { setError('Enter a valid amount'); return; }
    setBusy(true);
    try {
      const r = await loanApi.pay(loan.id, {
        payment_date: f.date, amount: f.amount ? cleanAmount(f.amount) : undefined, is_prepayment: f.type === 'prepayment',
        record_transaction: f.record, account_id: f.account ? Number(f.account) : undefined,
      });
      toast.success(r.closed ? '🎉 Loan fully repaid!' : `Payment recorded: ${money(r.principal)} principal, ${money(r.interest)} interest`);
      onSaved(); onClose();
    } catch (err) { setError(err.details?.amount ?? ''); toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={!!loan} onClose={onClose} title="Record a payment" description={loan?.name} size="sm"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="pay-form" loading={busy}>Record</Button></>}>
      <form id="pay-form" onSubmit={submit} noValidate className="space-y-4">
        <Select label="Payment type" value={f.type} onChange={(e) => setF((x) => ({ ...x, type: e.target.value }))}>
          <option value="emi">Scheduled EMI</option><option value="prepayment">Prepayment (reduces principal)</option>
        </Select>
        <MoneyInput label="Amount" optional={f.type === 'emi'} value={f.amount} onChange={(e) => setF((x) => ({ ...x, amount: e.target.value }))} error={error}
          hint={f.type === 'emi' ? `Leave empty for the EMI of ${loan ? money(loan.emi_amount) : ''}` : 'The full amount goes to principal; tenure shortens.'} currencySymbol={currencySymbol(user?.currency)} />
        <Input label="Date" type="date" value={f.date} onChange={(e) => setF((x) => ({ ...x, date: e.target.value }))} />
        <Toggle label="Also record as an expense" description="Adds an 'EMI & Loans' transaction so your account balance stays right." checked={f.record} onChange={(v) => setF((x) => ({ ...x, record: v }))} />
        {f.record && (
          <Select label="Paid from" value={f.account} onChange={(e) => setF((x) => ({ ...x, account: e.target.value }))}>
            <option value="">{loan?.account_name ? `Loan account (${loan.account_name})` : 'Select account'}</option>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
        )}
      </form>
    </Modal>
  );
}

function LoanDetail({ loanId, onChanged, onEdit, onPay }) {
  const money = useMoney();
  const toast = useToast();
  const chart = useChartTheme();
  const { data: loan, reload } = useApi(() => loanApi.get(loanId), [loanId]);
  if (!loan) return <Card className="p-6"><p className="text-sm text-slate-500">Loading loan…</p></Card>;
  const chartData = loan.chart.map((c, i) => ({ ...c, i, actual: c.kind === 'actual' ? Number(c.balance) : null, projected: c.kind === 'projected' || i === loan.payments.length ? Number(c.balance) : null }));
  const { payments } = loan; // API returns newest first
  const latest = payments[0];
  const undo = async () => {
    try { await loanApi.removePayment(loan.id, latest.id, !!latest.transaction_id); toast.success('Payment removed'); reload(); onChanged(); }
    catch (err) { toast.error(err.message); }
  };

  return (
    <Card key={loan.id}>
      <CardHeader icon={Landmark} title={loan.name} description={`${loan.lender ?? 'Lender not set'} · ${loan.annual_interest_rate}% p.a. · ${loan.tenure_months} months`}
        action={(
          <div className="flex gap-1">
            {loan.status === 'active' && <Button size="sm" icon={Banknote} onClick={() => onPay(loan)}>Record payment</Button>}
            <Button variant="ghost" size="icon-sm" onClick={() => onEdit(loan)} aria-label="Edit loan"><Pencil className="size-4" aria-hidden="true" /></Button>
          </div>
        )} />
      <div className="grid grid-cols-2 gap-3 px-5 pt-4 sm:grid-cols-4">
        {[['Outstanding', money(loan.outstanding)], ['EMI', money(loan.emi_amount)], ['Interest paid', money(loan.interest_paid)], ['Interest left', money(loan.remaining_interest)]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-slate-50 p-3 dark:bg-white/[0.03]"><p className="text-xs text-slate-500 dark:text-slate-400">{l}</p><p className="mt-0.5 truncate font-semibold tabular-nums text-slate-900 dark:text-white">{v}</p></div>
        ))}
      </div>
      <div className="px-5 pt-4">
        <div className="mb-1.5 flex justify-between text-xs text-slate-500 dark:text-slate-400">
          <span>{loan.progress_percent}% of principal repaid</span>
          <span>{loan.status === 'closed' ? 'Closed' : `${loan.remaining_months} EMIs left · payoff ${formatDate(loan.payoff_date, { month: 'short', year: 'numeric' })}`}</span>
        </div>
        <ProgressBar percent={loan.progress_percent} tone={loan.status === 'closed' ? 'success' : 'ok'} label="Principal repaid" />
        {loan.status === 'active' && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <CalendarClock className="size-3.5" aria-hidden="true" />Next EMI {formatDate(loan.next_due_date)}
            {loan.auto_pay && <Badge tone="brand" className="ml-1"><Zap className="size-3" aria-hidden="true" />Auto-pay</Badge>}
          </p>
        )}
      </div>
      <div className="px-3 pt-4">
        <div className="flex items-center justify-between px-2"><p className="text-sm font-medium text-slate-700 dark:text-slate-200">Payoff chart</p><Legend items={[{ label: 'Paid so far', color: chart.brand }, { label: 'Projected', color: chart.accent }]} /></div>
        <div className="h-56">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 10, right: 12, left: 4, bottom: 0 }}>
              <defs>
                <linearGradient id="gActual" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={chart.brand} stopOpacity={0.3} /><stop offset="100%" stopColor={chart.brand} stopOpacity={0} /></linearGradient>
                <linearGradient id="gProj" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={chart.accent} stopOpacity={0.2} /><stop offset="100%" stopColor={chart.accent} stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke={chart.grid} />
              <XAxis dataKey="i" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(i) => (i === 0 ? 'Start' : `M${i}`)} interval="preserveStartEnd" minTickGap={30} />
              <YAxis tickLine={false} axisLine={false} width={56} tick={{ fill: chart.axis, fontSize: 11 }} tickFormatter={(v) => money(v, { compact: true })} />
              <Tooltip content={<ChartTooltip format={(v) => money(v)} labelFormat={(i) => (i === 0 ? 'Start' : `After payment ${i}`)} />} />
              <Area type="monotone" dataKey="actual" name="Balance" stroke={chart.brand} fill="url(#gActual)" strokeWidth={2} connectNulls={false} />
              <Area type="monotone" dataKey="projected" name="Projected" stroke={chart.accent} strokeDasharray="5 4" fill="url(#gProj)" strokeWidth={2} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>
      <div className="px-5 pb-4 pt-2">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-200">Payment history</p>
          {latest && <Button variant="ghost" size="sm" icon={Undo2} onClick={undo}>Undo latest</Button>}
        </div>
        {loan.payments.length === 0 ? <p className="text-sm text-slate-500">No payments recorded yet.</p> : (
          <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-100 dark:border-white/[0.06]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-slate-50 text-left text-slate-500 dark:bg-ink-800 dark:text-slate-400">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2 text-right">Paid</th><th className="px-3 py-2 text-right">Principal</th><th className="px-3 py-2 text-right">Interest</th><th className="px-3 py-2 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums text-slate-700 dark:divide-white/[0.05] dark:text-slate-200">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2">{formatDate(p.payment_date)}{p.is_prepayment ? <Badge tone="brand" className="ml-1.5">Prepay</Badge> : null}</td>
                    <td className="px-3 py-2 text-right">{money(p.amount)}</td><td className="px-3 py-2 text-right">{money(p.principal_component)}</td>
                    <td className="px-3 py-2 text-right">{money(p.interest_component)}</td><td className="px-3 py-2 text-right font-medium">{money(p.balance_after)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Card>
  );
}

export default function LoansPage() {
  const money = useMoney();
  const toast = useToast();
  const { data, loading, error, reload, setData } = useApi(() => loanApi.list(), []);
  const { accounts } = useLookups();
  const [selected, setSelected] = useState(null);
  const [editing, setEditing] = useState(null);
  const [paying, setPaying] = useState(null);
  const [calc, setCalc] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [version, setVersion] = useState(0);

  if (!data && loading) return <PageLoader />;
  if (!data && error) return <ErrorState error={error} onRetry={reload} />;
  const current = selected ?? data.loans[0]?.id;
  const refresh = () => { reload(); setVersion((v) => v + 1); };

  return (
    <>
      <PageHeader title="Loans & EMI" description="Outstanding balances, EMI schedules and payoff projections."
        actions={<><Button variant="secondary" icon={Calculator} onClick={() => setCalc(true)}>EMI calculator</Button><Button icon={Plus} onClick={() => setEditing({})}>Add loan</Button></>} />

      {data.loans.length === 0 ? (
        <Card><EmptyState icon={Landmark} title="No loans" message="Add a home, car, personal or education loan to track its EMI and balance." action={<Button icon={Plus} onClick={() => setEditing({})}>Add loan</Button>} /></Card>
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-3">
            <StatCard label="Total outstanding" value={data.totals.outstanding} format={money} icon={Landmark} tone="expense" />
            <StatCard label="Monthly EMIs" value={data.totals.monthly_emi} format={money} icon={CalendarClock} delay={0.05} />
            <StatCard label="Interest paid so far" value={data.totals.interest_paid} format={money} icon={Banknote} tone="accent" delay={0.1} />
          </div>
          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <div className="space-y-3">
              {data.loans.map((l) => (
                <div key={l.id} className="relative">
                <button type="button" onClick={() => setSelected(l.id)} aria-pressed={current === l.id}
                  className={cn('w-full rounded-[var(--radius-card)] border bg-white/60 backdrop-blur-md p-4 text-left transition dark:bg-ink-850/50',
                    current === l.id ? 'border-brand-400 ring-4 ring-brand-500/10 dark:border-brand-400/60' : 'border-slate-200/80 hover:border-slate-300 dark:border-white/[0.06] dark:hover:border-white/15')}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0"><p className="truncate font-semibold text-slate-900 dark:text-white">{l.name}</p><p className="text-xs text-slate-500 dark:text-slate-400">{titleCase(l.loan_type)} · {money(l.emi_amount)}/month</p></div>
                    <Badge tone={l.status === 'active' ? 'brand' : 'success'}>{l.status === 'active' ? 'Active' : 'Closed'}</Badge>
                  </div>
                  <p className="mt-3 text-lg font-semibold tabular-nums text-slate-900 dark:text-white">{money(l.outstanding)}</p>
                  <ProgressBar percent={l.progress_percent} tone={l.status === 'closed' ? 'success' : 'ok'} className="mt-2" label={`${l.name} repaid`} />
                  <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">{l.progress_percent}% repaid</p>
                </button>
                <Button variant="danger-ghost" size="icon-sm" className="absolute bottom-2 right-2" onClick={() => setDeleting(l)} aria-label={`Delete ${l.name}`}>
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </Button>
                </div>
              ))}
            </div>
            <div className="lg:col-span-2">
              {current && <LoanDetail key={`${current}-${version}`} loanId={current} onChanged={reload} onEdit={setEditing} onPay={setPaying} />}
            </div>
          </div>
        </>
      )}

      <CalculatorModal open={calc} onClose={() => setCalc(false)} />
      <LoanForm open={!!editing} onClose={() => setEditing(null)} loan={editing?.id ? editing : null} accounts={accounts} onSaved={refresh} />
      <PaymentForm loan={paying} onClose={() => setPaying(null)} accounts={accounts} onSaved={refresh} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete loan?"
        message={`"${deleting?.name}" and its payment history will be deleted${deleting?.auto_pay ? ', and auto-pay stops' : ''}. EMI transactions already recorded are kept.`}
        onConfirm={async () => {
          await loanApi.remove(deleting.id);
          toast.success('Loan deleted');
          // Drop it locally first so the detail panel never re-requests the deleted loan.
          setData((d) => ({ ...d, loans: d.loans.filter((l) => l.id !== deleting.id) }));
          setSelected(null); refresh();
        }} />
    </>
  );
}
