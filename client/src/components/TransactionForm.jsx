import { useEffect, useMemo, useState } from 'react';
import { Paperclip, Trash2, Upload } from 'lucide-react';
import { Modal } from './ui/Modal.jsx';
import { Button } from './ui/Button.jsx';
import { Input, MoneyInput, Select, Segmented, Textarea } from './ui/Form.jsx';
import { transactionApi } from '../services/financeService.js';
import { useAuth, useToast } from '../hooks/useAuth.js';
import { cleanAmount, currencySymbol, isAmount, todayISO } from '../utils/format.js';

const empty = (type = 'expense') => ({
  type, account_id: '', to_account_id: '', category_id: '', amount: '', txn_date: todayISO(), description: '', notes: '', payment_method: '',
});

const METHODS = ['upi', 'card', 'cash', 'netbanking', 'neft', 'cheque', 'auto', 'other'];
const METHOD_LABELS = { upi: 'UPI', card: 'Card', cash: 'Cash', netbanking: 'Net banking', neft: 'NEFT', cheque: 'Cheque', auto: 'Auto-debit', other: 'Other' };

/** Add / edit an income, expense or transfer. Includes receipt attachments when editing. */
export function TransactionForm({ open, onClose, onSaved, transaction, accounts, categories, defaultType = 'expense' }) {
  const toast = useToast();
  const { user } = useAuth();
  const [form, setForm] = useState(empty(defaultType));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [uploading, setUploading] = useState(false);
  const editing = !!transaction?.id;

  // Reset the form each time the modal opens (state adjustment during render, not in an effect).
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setErrors({});
      setAttachments([]);
      if (transaction?.id) {
        setForm({
          type: transaction.type, account_id: String(transaction.account_id), to_account_id: transaction.to_account_id ? String(transaction.to_account_id) : '',
          category_id: transaction.category_id ? String(transaction.category_id) : '', amount: transaction.amount, txn_date: transaction.txn_date,
          description: transaction.description, notes: transaction.notes ?? '', payment_method: transaction.payment_method ?? '',
        });
      } else {
        const firstAccount = accounts.find((a) => !a.is_archived);
        setForm({ ...empty(defaultType), account_id: firstAccount ? String(firstAccount.id) : '' });
      }
    }
  }

  // Load existing receipts when editing.
  const editId = open ? transaction?.id : undefined;
  useEffect(() => {
    if (!editId) return undefined;
    let live = true;
    transactionApi.get(editId).then((t) => { if (live) setAttachments(t.attachments); }).catch(() => {});
    return () => { live = false; };
  }, [editId]);

  const activeAccounts = accounts.filter((a) => !a.is_archived || String(a.id) === form.account_id || String(a.id) === form.to_account_id);
  const typeCategories = useMemo(() => categories.filter((c) => c.type === form.type), [categories, form.type]);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const errs = {};
    if (!form.account_id) errs.account_id = 'Choose an account';
    if (!isAmount(form.amount)) errs.amount = 'Enter an amount greater than 0 (max 2 decimals)';
    if (!form.txn_date) errs.txn_date = 'Choose a date';
    if (!form.description.trim()) errs.description = 'Add a short description';
    if (form.type === 'transfer') {
      if (!form.to_account_id) errs.to_account_id = 'Choose the destination account';
      else if (form.to_account_id === form.account_id) errs.to_account_id = 'Choose a different account';
    } else if (!form.category_id) errs.category_id = 'Choose a category';
    return errs;
  };

  const submit = async (e) => {
    e.preventDefault();
    const errs = validate();
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const body = {
      type: form.type, account_id: Number(form.account_id), amount: cleanAmount(form.amount), txn_date: form.txn_date,
      description: form.description.trim(), notes: form.notes.trim() || null, payment_method: form.payment_method || null,
      to_account_id: form.type === 'transfer' ? Number(form.to_account_id) : null,
      category_id: form.type === 'transfer' ? null : Number(form.category_id),
    };
    try {
      const saved = editing ? await transactionApi.update(transaction.id, body) : await transactionApi.create(body);
      toast.success(editing ? 'Transaction updated' : 'Transaction added');
      window.dispatchEvent(new CustomEvent('notifications:changed'));
      onSaved?.(saved);
      onClose();
    } catch (err) {
      setErrors(err.details ?? {});
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };

  const upload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { toast.error('File is larger than 5 MB'); return; }
    setUploading(true);
    try {
      const a = await transactionApi.upload(transaction.id, file);
      setAttachments((list) => [...list, a]);
      toast.success('Receipt attached');
      onSaved?.();
    } catch (err) { toast.error(err.message); } finally { setUploading(false); }
  };

  const removeAttachment = async (id) => {
    try {
      await transactionApi.removeAttachment(id);
      setAttachments((list) => list.filter((a) => a.id !== id));
      onSaved?.();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <Modal
      open={open} onClose={onClose} title={editing ? 'Edit transaction' : 'Add transaction'}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="txn-form" loading={busy}>{editing ? 'Save changes' : 'Add transaction'}</Button>
        </>
      )}
    >
      <form id="txn-form" onSubmit={submit} noValidate className="space-y-4">
        <Segmented
          label="Transaction type" value={form.type}
          onChange={(type) => setForm((f) => ({ ...f, type, category_id: f.type === type ? f.category_id : '' }))}
          options={[
            { value: 'expense', label: 'Expense', activeClass: 'text-rose-600 dark:text-rose-400' },
            { value: 'income', label: 'Income', activeClass: 'text-emerald-600 dark:text-emerald-400' },
            { value: 'transfer', label: 'Transfer', activeClass: 'text-brand-600 dark:text-brand-300' },
          ]}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <MoneyInput label="Amount" value={form.amount} onChange={set('amount')} error={errors.amount} currencySymbol={currencySymbol(user?.currency)} autoFocus />
          <Input label="Date" type="date" value={form.txn_date} onChange={set('txn_date')} error={errors.txn_date} max="2100-12-31" />
        </div>
        <Input label="Description" value={form.description} onChange={set('description')} error={errors.description} maxLength={160}
          placeholder={form.type === 'income' ? 'e.g. Salary for December' : form.type === 'transfer' ? 'e.g. Move to savings' : 'e.g. Groceries at DMart'} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select label={form.type === 'transfer' ? 'From account' : 'Account'} value={form.account_id} onChange={set('account_id')} error={errors.account_id}>
            <option value="">Select account</option>
            {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </Select>
          {form.type === 'transfer' ? (
            <Select label="To account" value={form.to_account_id} onChange={set('to_account_id')} error={errors.to_account_id}>
              <option value="">Select account</option>
              {activeAccounts.filter((a) => String(a.id) !== form.account_id).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          ) : (
            <Select label="Category" value={form.category_id} onChange={set('category_id')} error={errors.category_id}>
              <option value="">Select category</option>
              {typeCategories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          )}
        </div>
        <Select label="Payment method" optional value={form.payment_method} onChange={set('payment_method')}>
          <option value="">Not specified</option>
          {METHODS.map((m) => <option key={m} value={m}>{METHOD_LABELS[m]}</option>)}
        </Select>
        <Textarea label="Notes" optional value={form.notes} onChange={set('notes')} maxLength={1000} />

        {editing && (
          <div>
            <p className="mb-2 text-sm font-medium text-slate-700 dark:text-slate-200">Receipts</p>
            <ul className="space-y-1.5">
              {attachments.map((a) => (
                <li key={a.id} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-white/[0.03]">
                  <Paperclip className="size-4 text-slate-400" aria-hidden="true" />
                  <a href={transactionApi.attachmentUrl(a.id)} target="_blank" rel="noreferrer" className="flex-1 truncate text-brand-600 hover:underline dark:text-accent-400">{a.original_name}</a>
                  <span className="text-xs text-slate-400">{Math.ceil(a.size_bytes / 1024)} KB</span>
                  <Button variant="danger-ghost" size="icon-sm" onClick={() => removeAttachment(a.id)} aria-label={`Remove ${a.original_name}`}><Trash2 className="size-3.5" aria-hidden="true" /></Button>
                </li>
              ))}
            </ul>
            <label className="mt-2 inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-600 hover:border-brand-400 hover:text-brand-600 dark:border-white/15 dark:text-slate-300">
              <Upload className="size-4" aria-hidden="true" /> {uploading ? 'Uploading…' : 'Attach receipt (JPG, PNG, WebP or PDF, max 5 MB)'}
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" onChange={upload} disabled={uploading} />
            </label>
          </div>
        )}
      </form>
    </Modal>
  );
}
