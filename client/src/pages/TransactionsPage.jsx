import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Plus, Search, Pencil, Trash2, Paperclip, Receipt, FilterX, Repeat, SlidersHorizontal } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Input, Select, inputClass } from '../components/ui/Form.jsx';
import { SelectMenu } from '../components/ui/SelectMenu.jsx';
import { CategoryIcon } from '../components/ui/CategoryIcon.jsx';
import { ConfirmDialog } from '../components/ui/Modal.jsx';
import { EmptyState, ErrorState, Pagination } from '../components/ui/Feedback.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { TransactionForm } from '../components/TransactionForm.jsx';
import { transactionApi } from '../services/financeService.js';
import { useApi, useMoney, useToast } from '../hooks/useAuth.js';
import { useLookups } from '../hooks/useLookups.js';
import { formatDate } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const FILTER_KEYS = ['q', 'type', 'account_id', 'category_id', 'from', 'to', 'min', 'max', 'sort', 'page'];

export default function TransactionsPage() {
  const money = useMoney();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const filters = Object.fromEntries(FILTER_KEYS.map((k) => [k, params.get(k) ?? '']));
  const [search, setSearch] = useState(filters.q);
  const [showFilters, setShowFilters] = useState(Boolean(filters.account_id || filters.category_id || filters.from || filters.to || filters.min || filters.max));
  const [editing, setEditing] = useState(null); // null | {} (new) | txn
  const [deleting, setDeleting] = useState(null);
  const lookups = useLookups();

  const key = params.toString();
  const { data, loading, error, reload } = useApi(() => transactionApi.list({ ...filters, limit: 20 }), [key]);

  const update = (patch) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) { if (v) next.set(k, v); else next.delete(k); }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced search box
  useEffect(() => {
    if (search === filters.q) return undefined;
    const t = setTimeout(() => update({ q: search.trim() }), 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const hasFilters = FILTER_KEYS.some((k) => k !== 'page' && k !== 'sort' && filters[k]);
  const clear = () => { setSearch(''); setParams(new URLSearchParams(), { replace: true }); };

  const remove = async () => {
    await transactionApi.remove(deleting.id);
    toast.success('Transaction deleted');
    window.dispatchEvent(new CustomEvent('notifications:changed'));
    reload();
  };

  const rows = data?.data ?? [];
  const meta = data?.meta;
  const categoriesForType = lookups.categories.filter((c) => !filters.type || filters.type === 'transfer' || c.type === filters.type);

  return (
    <>
      <PageHeader
        title="Transactions"
        description="Every income, expense and transfer across your accounts."
        actions={<Button icon={Plus} onClick={() => setEditing({})} disabled={!lookups.accounts.length}>Add transaction</Button>}
      />

      <Card className="mb-5 p-4">
        <div className="flex flex-col gap-3 lg:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search description, notes or category"
              aria-label="Search transactions" className={cn(inputClass, 'pl-10')} />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:flex">
            <SelectMenu aria-label="Type" value={filters.type} onChange={(e) => update({ type: e.target.value, category_id: '' })} className="sm:w-36">
              <option value="">All types</option><option value="expense">Expenses</option><option value="income">Income</option><option value="transfer">Transfers</option>
            </SelectMenu>
            <SelectMenu aria-label="Sort" value={filters.sort || 'date_desc'} onChange={(e) => update({ sort: e.target.value === 'date_desc' ? '' : e.target.value })} className="sm:w-44">
              <option value="date_desc">Newest first</option><option value="date_asc">Oldest first</option>
              <option value="amount_desc">Largest amount</option><option value="amount_asc">Smallest amount</option>
            </SelectMenu>
            <Button variant="secondary" icon={SlidersHorizontal} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>Filters</Button>
            {hasFilters && <Button variant="ghost" icon={FilterX} onClick={clear}>Clear</Button>}
          </div>
        </div>
        {showFilters && (
          <div className="mt-3 grid gap-3 border-t border-slate-100 pt-3 sm:grid-cols-2 lg:grid-cols-6 dark:border-white/[0.06]">
            <Select label="Account" value={filters.account_id} onChange={(e) => update({ account_id: e.target.value })}>
              <option value="">All accounts</option>
              {lookups.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
            <Select label="Category" value={filters.category_id} onChange={(e) => update({ category_id: e.target.value })} disabled={filters.type === 'transfer'}>
              <option value="">All categories</option>
              <option value="none">Uncategorised</option>
              {categoriesForType.map((c) => <option key={c.id} value={c.id}>{c.name}{!filters.type ? ` (${c.type})` : ''}</option>)}
            </Select>
            <Input label="From" type="date" value={filters.from} onChange={(e) => update({ from: e.target.value })} />
            <Input label="To" type="date" value={filters.to} min={filters.from || undefined} onChange={(e) => update({ to: e.target.value })} />
            <Input label="Min amount" inputMode="decimal" value={filters.min} onChange={(e) => update({ min: e.target.value.replace(/[^\d.]/g, '') })} />
            <Input label="Max amount" inputMode="decimal" value={filters.max} onChange={(e) => update({ max: e.target.value.replace(/[^\d.]/g, '') })} />
          </div>
        )}
      </Card>

      {meta && (
        <div className="mb-4 grid grid-cols-3 gap-3 text-sm">
          {[
            ['Results', meta.total, 'text-slate-900 dark:text-white', false],
            ['Income', meta.totals.income, 'text-emerald-600 dark:text-emerald-400', true],
            ['Expenses', meta.totals.expense, 'text-rose-600 dark:text-rose-400', true],
          ].map(([label, value, cls, isMoney]) => (
            <div key={label} className="rounded-xl border border-slate-200/80 bg-white/60 backdrop-blur-md px-4 py-3 dark:border-white/[0.06] dark:bg-ink-850/50">
              <p className="text-xs text-slate-500 dark:text-slate-400">{label}{hasFilters ? ' (filtered)' : ''}</p>
              <p className={cn('mt-0.5 truncate font-semibold tabular-nums', cls)}>{isMoney ? money(value) : value}</p>
            </div>
          ))}
        </div>
      )}

      <Card>
        {error && !data ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? (
          <div className="space-y-3 p-5">{[...Array(6)].map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={Receipt}
            title={hasFilters ? 'No matching transactions' : 'No transactions yet'}
            message={hasFilters ? 'Try different filters or clear them.' : lookups.accounts.length ? 'Add your first income or expense to get started.' : 'Add an account first, then record transactions.'}
            action={hasFilters ? <Button variant="secondary" onClick={clear}>Clear filters</Button> : null}
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className={cn('hidden overflow-x-auto md:block', loading && 'opacity-60')}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                    <th scope="col" className="px-5 py-3">Description</th>
                    <th scope="col" className="px-3 py-3">Category</th>
                    <th scope="col" className="px-3 py-3">Account</th>
                    <th scope="col" className="px-3 py-3">Date</th>
                    <th scope="col" className="px-3 py-3 text-right">Amount</th>
                    <th scope="col" className="px-5 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {rows.map((t) => (
                    <tr key={t.id} className="group hover:bg-slate-50/70 dark:hover:bg-white/[0.02]">
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <CategoryIcon icon={t.category_icon} color={t.category_color} transfer={t.type === 'transfer'} size="sm" />
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate font-medium text-slate-800 dark:text-slate-100">
                              {t.description}
                              {t.recurring_rule_id && <Repeat className="size-3 text-slate-400" aria-label="Recurring" />}
                              {t.attachment_count > 0 && <Paperclip className="size-3 text-slate-400" aria-label="Has receipt" />}
                            </p>
                            {t.notes && <p className="max-w-xs truncate text-xs text-slate-500 dark:text-slate-400">{t.notes}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{t.type === 'transfer' ? 'Transfer' : t.category_name ?? 'Uncategorised'}</td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{t.type === 'transfer' ? `${t.account_name} → ${t.to_account_name}` : t.account_name}</td>
                      <td className="whitespace-nowrap px-3 py-3 text-slate-600 dark:text-slate-300">{formatDate(t.txn_date)}</td>
                      <td className={cn('whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums',
                        t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : t.type === 'expense' ? 'text-slate-900 dark:text-white' : 'text-slate-500')}>
                        {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{money(t.amount)}
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1 opacity-70 transition group-hover:opacity-100 focus-within:opacity-100">
                          <Button variant="ghost" size="icon-sm" onClick={() => setEditing(t)} aria-label={`Edit ${t.description}`}><Pencil className="size-4" aria-hidden="true" /></Button>
                          <Button variant="danger-ghost" size="icon-sm" onClick={() => setDeleting(t)} aria-label={`Delete ${t.description}`}><Trash2 className="size-4" aria-hidden="true" /></Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Mobile list */}
            <ul className="divide-y divide-slate-100 md:hidden dark:divide-white/[0.05]">
              {rows.map((t) => (
                <li key={t.id}>
                  <button type="button" onClick={() => setEditing(t)} className="flex w-full items-center gap-3 px-4 py-3 text-left">
                    <CategoryIcon icon={t.category_icon} color={t.category_color} transfer={t.type === 'transfer'} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-100">{t.description}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{t.type === 'transfer' ? 'Transfer' : t.category_name} · {formatDate(t.txn_date, { day: 'numeric', month: 'short' })}</p>
                    </div>
                    <p className={cn('text-sm font-semibold tabular-nums', t.type === 'income' ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-900 dark:text-white')}>
                      {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{money(t.amount)}
                    </p>
                  </button>
                </li>
              ))}
            </ul>
            <Pagination page={meta.page} pages={meta.pages} total={meta.total} label="transactions" onChange={(p) => update({ page: String(p) })} />
          </>
        )}
      </Card>

      <TransactionForm
        open={!!editing} onClose={() => setEditing(null)} transaction={editing?.id ? editing : null} onSaved={reload}
        accounts={lookups.accounts} categories={lookups.categories}
        defaultType={filters.type === 'income' || filters.type === 'transfer' ? filters.type : 'expense'}
      />
      <ConfirmDialog
        open={!!deleting} onClose={() => setDeleting(null)} onConfirm={remove} title="Delete transaction?"
        message={deleting ? `"${deleting.description}" (${money(deleting.amount)}) will be permanently removed and account balances recalculated.` : ''}
      />
    </>
  );
}
