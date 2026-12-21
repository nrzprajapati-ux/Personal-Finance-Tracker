import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Lock, Tags, AlertTriangle, Plus, Pencil, Trash2, Save } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input, MoneyInput, PasswordInput, Select, Segmented } from '../components/ui/Form.jsx';
import { Modal, ConfirmDialog } from '../components/ui/Modal.jsx';
import { CategoryIcon, ICONS, ICON_NAMES } from '../components/ui/CategoryIcon.jsx';
import { categoryApi, profileApi } from '../services/financeService.js';
import { useApi, useAuth, useToast } from '../hooks/useAuth.js';
import { cleanAmount, currencySymbol, formatDate } from '../utils/format.js';
import { PasswordChecklist, passwordRules } from './auth/RegisterPage.jsx';
import { cn } from '../utils/cn.js';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD', 'AUD', 'CAD', 'JPY'];
const COLORS = ['#F97316', '#84CC16', '#6366F1', '#EAB308', '#0EA5E9', '#EC4899', '#A855F7', '#EF4444', '#10B981', '#14B8A6', '#64748B', '#D97706'];

function ProfileCard() {
  const { user, updateProfile } = useAuth();
  const toast = useToast();
  const [f, setF] = useState({ name: user.name, email: user.email, currency: user.currency, monthly_income_target: user.monthly_income_target ?? '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    if (f.name.trim().length < 2) errs.name = 'At least 2 characters';
    if (!/^\S+@\S+\.\S+$/.test(f.email)) errs.email = 'Enter a valid email';
    const target = cleanAmount(f.monthly_income_target);
    if (target && !/^\d{1,10}(\.\d{1,2})?$/.test(target)) errs.monthly_income_target = 'Enter a valid amount';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await updateProfile({ name: f.name.trim(), email: f.email.trim(), currency: f.currency, monthly_income_target: target || null });
      toast.success('Profile saved');
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <CardHeader icon={User} title="Profile" description={`Member since ${formatDate(user.created_at)}`} />
      <form onSubmit={save} noValidate className="grid gap-4 px-5 pb-5 pt-4 sm:grid-cols-2">
        <Input label="Name" value={f.name} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} error={errors.name} maxLength={100} />
        <Input label="Email" type="email" value={f.email} onChange={(e) => setF((x) => ({ ...x, email: e.target.value }))} error={errors.email} />
        {user.role === 'user' && (
          <>
            <Select label="Currency" value={f.currency} onChange={(e) => setF((x) => ({ ...x, currency: e.target.value }))} hint="Changes how amounts are displayed; amounts are not converted.">
              {CURRENCIES.map((c) => <option key={c} value={c}>{c} ({currencySymbol(c)})</option>)}
            </Select>
            <MoneyInput label="Monthly income target" optional value={f.monthly_income_target} onChange={(e) => setF((x) => ({ ...x, monthly_income_target: e.target.value }))}
              error={errors.monthly_income_target} hint="Used by the budget planner." currencySymbol={currencySymbol(f.currency)} />
          </>
        )}
        <div className="sm:col-span-2"><Button type="submit" icon={Save} loading={busy}>Save profile</Button></div>
      </form>
    </Card>
  );
}

function PasswordCard() {
  const toast = useToast();
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const save = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!f.current) errs.current_password = 'Enter your current password';
    if (!passwordRules.every((r) => r.test(f.next))) errs.new_password = 'Password does not meet the requirements';
    if (f.confirm !== f.next) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await profileApi.changePassword({ current_password: f.current, new_password: f.next });
      toast.success('Password changed');
      setF({ current: '', next: '', confirm: '' });
    } catch (err) { setErrors(err.details ?? {}); toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <Card>
      <CardHeader icon={Lock} title="Change password" />
      <form onSubmit={save} noValidate className="space-y-4 px-5 pb-5 pt-4">
        <PasswordInput label="Current password" autoComplete="current-password" value={f.current} onChange={(e) => setF((x) => ({ ...x, current: e.target.value }))} error={errors.current_password} />
        <div>
          <PasswordInput label="New password" autoComplete="new-password" value={f.next} onChange={(e) => setF((x) => ({ ...x, next: e.target.value }))} error={errors.new_password} />
          <PasswordChecklist password={f.next} />
        </div>
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={f.confirm} onChange={(e) => setF((x) => ({ ...x, confirm: e.target.value }))} error={errors.confirm} />
        <Button type="submit" loading={busy}>Update password</Button>
      </form>
    </Card>
  );
}

function CategoryForm({ open, onClose, category, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) { setError(''); setF(category ? { name: category.name, type: category.type, icon: category.icon, color: category.color } : { name: '', type: 'expense', icon: 'circle', color: COLORS[0] }); }
  }
  const save = async (e) => {
    e.preventDefault();
    if (!f.name.trim()) { setError('Name is required'); return; }
    setBusy(true);
    try {
      if (category) await categoryApi.update(category.id, { name: f.name.trim(), icon: f.icon, color: f.color });
      else await categoryApi.create({ name: f.name.trim(), type: f.type, icon: f.icon, color: f.color });
      toast.success(category ? 'Category updated' : 'Category added');
      onSaved(); onClose();
    } catch (err) { setError(err.details?.name ?? err.message); } finally { setBusy(false); }
  };
  return (
    <Modal open={open} onClose={onClose} title={category ? 'Edit category' : 'New category'}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" form="cat-form" loading={busy}>Save</Button></>}>
      <form id="cat-form" onSubmit={save} noValidate className="space-y-4">
        {!category && <Segmented label="Type" value={f.type} onChange={(type) => setF((x) => ({ ...x, type }))} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} />}
        <div className="flex items-end gap-3">
          <CategoryIcon icon={f.icon} color={f.color} size="lg" />
          <Input label="Name" value={f.name ?? ''} onChange={(e) => setF((x) => ({ ...x, name: e.target.value }))} error={error} maxLength={60} className="flex-1" autoFocus />
        </div>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Icon</legend>
          <div className="grid grid-cols-8 gap-1.5 sm:grid-cols-12">
            {ICON_NAMES.map((name) => {
              const Icon = ICONS[name];
              return (
                <button key={name} type="button" onClick={() => setF((x) => ({ ...x, icon: name }))} aria-label={name} aria-pressed={f.icon === name}
                  className={cn('grid aspect-square place-items-center rounded-lg border', f.icon === name ? 'border-brand-500 bg-brand-50 text-brand-600 dark:bg-brand-500/10' : 'border-transparent text-slate-500 hover:bg-slate-100 dark:hover:bg-white/5')}>
                  <Icon className="size-4" aria-hidden="true" />
                </button>
              );
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Colour</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((c) => <button key={c} type="button" aria-label={`Colour ${c}`} aria-pressed={f.color === c} onClick={() => setF((x) => ({ ...x, color: c }))}
              className={cn('size-7 rounded-full ring-offset-2 dark:ring-offset-ink-850', f.color === c && 'ring-2 ring-slate-900 dark:ring-white')} style={{ backgroundColor: c }} />)}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

function CategoriesCard() {
  const toast = useToast();
  const { data, reload } = useApi(() => categoryApi.list(), []);
  const [type, setType] = useState('expense');
  const [editing, setEditing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const list = (data ?? []).filter((c) => c.type === type);
  return (
    <Card>
      <CardHeader icon={Tags} title="Categories" description="Default categories are shared; add your own for anything else." action={<Button size="sm" icon={Plus} onClick={() => setEditing({})}>Add</Button>} />
      <div className="px-5 pt-4"><Segmented label="Category type" value={type} onChange={setType} options={[{ value: 'expense', label: 'Expense' }, { value: 'income', label: 'Income' }]} /></div>
      <ul className="grid gap-2 px-5 pb-5 pt-4 sm:grid-cols-2">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-3 rounded-xl border border-slate-100 px-3 py-2 dark:border-white/[0.06]">
            <CategoryIcon icon={c.icon} color={c.color} size="sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{c.name}</p>
              <p className="text-[11px] text-slate-400">{c.editable ? 'Custom' : 'Default'} · used {c.usage_count}×</p>
            </div>
            {c.editable && (
              <>
                <Button variant="ghost" size="icon-sm" onClick={() => setEditing(c)} aria-label={`Edit ${c.name}`}><Pencil className="size-3.5" aria-hidden="true" /></Button>
                <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(c)} aria-label={`Delete ${c.name}`}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
              </>
            )}
          </li>
        ))}
      </ul>
      <CategoryForm open={!!editing} onClose={() => setEditing(null)} category={editing?.id ? editing : null} onSaved={reload} />
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete category?"
        message={`"${deleting?.name}" will be removed${deleting?.usage_count ? `; its ${deleting.usage_count} transactions are kept as "Uncategorised"` : ''}. Budgets for it are deleted.`}
        onConfirm={async () => { await categoryApi.remove(deleting.id); toast.success('Category deleted'); reload(); }} />
    </Card>
  );
}

function DangerZone() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  return (
    <Card className="border-rose-200 dark:border-rose-500/20">
      <CardHeader icon={AlertTriangle} title="Delete account" description="Permanently removes your account and all financial data. This cannot be undone." />
      <div className="px-5 pb-5 pt-4"><Button variant="danger" onClick={() => { setPassword(''); setError(''); setOpen(true); }}>Delete my account</Button></div>
      <ConfirmDialog open={open} onClose={() => setOpen(false)} title="Delete your account?" confirmLabel="Delete everything"
        message="All accounts, transactions, budgets, goals, loans and notifications will be permanently deleted."
        onConfirm={async () => {
          try { await profileApi.remove({ password }); setUser(null); navigate('/login', { replace: true }); }
          catch (err) { setError(err.details?.password ?? err.message); throw err; }
        }}>
        <PasswordInput label="Confirm with your password" className="mt-4" value={password} onChange={(e) => setPassword(e.target.value)} error={error} />
      </ConfirmDialog>
    </Card>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  return (
    <>
      <PageHeader title="Settings" description="Your profile, security and preferences." />
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-5"><ProfileCard />{user.role === 'user' && <DangerZone />}</div>
        <div className="space-y-5"><PasswordCard /></div>
        {user.role === 'user' && <div className="lg:col-span-2"><CategoriesCard /></div>}
      </div>
    </>
  );
}
