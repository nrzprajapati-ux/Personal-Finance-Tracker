import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, ChartPie, Landmark, Repeat, Target, Info, ArrowRight } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { EmptyState, ErrorState, Pagination } from '../components/ui/Feedback.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { notificationApi } from '../services/financeService.js';
import { useApi, useToast } from '../hooks/useAuth.js';
import { formatRelative } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const TYPES = {
  budget_alert: { label: 'Budgets', icon: ChartPie },
  emi_reminder: { label: 'EMIs', icon: Landmark },
  subscription_reminder: { label: 'Subscriptions', icon: Repeat },
  goal: { label: 'Goals', icon: Target },
  system: { label: 'System', icon: Info },
};
const tone = {
  info: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400',
  danger: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
};
const changed = () => window.dispatchEvent(new CustomEvent('notifications:changed'));

export default function NotificationsPage() {
  const toast = useToast();
  const [filter, setFilter] = useState({ unread: '', type: '', page: 1 });
  const { data, loading, error, reload, setData } = useApi(() => notificationApi.list({ ...filter, limit: 15 }), [filter.unread, filter.type, filter.page]);

  const markRead = async (n) => {
    if (n.is_read) return;
    await notificationApi.markRead(n.id);
    setData((d) => ({ ...d, data: d.data.map((x) => (x.id === n.id ? { ...x, is_read: true } : x)), meta: { ...d.meta, unread: d.meta.unread - 1 } }));
    changed();
  };
  const remove = async (n) => { await notificationApi.remove(n.id); reload(); changed(); };
  const readAll = async () => { const r = await notificationApi.markAllRead(); toast.success(`${r.updated} marked as read`); reload(); changed(); };

  const chips = [['', 'All'], ...Object.entries(TYPES).map(([k, v]) => [k, v.label])];

  return (
    <>
      <PageHeader title="Notifications" description="Budget alerts, EMI and subscription reminders, and goal updates."
        actions={data?.meta.unread > 0 && <Button variant="secondary" icon={CheckCheck} onClick={readAll}>Mark all read ({data.meta.unread})</Button>} />
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {chips.map(([k, l]) => (
          <button key={k || 'all'} type="button" aria-pressed={filter.type === k} onClick={() => setFilter((f) => ({ ...f, type: k, page: 1 }))}
            className={cn('rounded-full px-3 py-1.5 text-sm font-medium transition', filter.type === k ? 'bg-brand-600 text-white dark:bg-brand-500' : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-white/5 dark:text-slate-300 dark:ring-white/10')}>
            {l}
          </button>
        ))}
        <label className="ml-auto flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <input type="checkbox" className="size-4 rounded accent-brand-600" checked={filter.unread === 'true'} onChange={(e) => setFilter((f) => ({ ...f, unread: e.target.checked ? 'true' : '', page: 1 }))} />
          Unread only
        </label>
      </div>
      <Card>
        {error && !data ? <ErrorState error={error} onRetry={reload} /> : loading && !data ? (
          <div className="space-y-3 p-5">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-16" />)}</div>
        ) : data.data.length === 0 ? <EmptyState icon={Bell} title="No notifications" message={filter.unread || filter.type ? 'Nothing matches this filter.' : "You're all caught up."} /> : (
          <>
            <ul className="divide-y divide-slate-100 dark:divide-white/[0.05]">
              {data.data.map((n) => {
                const T = TYPES[n.type] ?? TYPES.system;
                return (
                  <li key={n.id} className={cn('group flex gap-3 px-5 py-4', !n.is_read && 'bg-brand-50/40 dark:bg-brand-500/[0.04]')} onMouseEnter={() => markRead(n)}>
                    <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', tone[n.severity])}><T.icon className="size-5" aria-hidden="true" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-medium text-slate-900 dark:text-white">
                        {!n.is_read && <span className="size-2 rounded-full bg-brand-500" aria-label="Unread" />}{n.title}
                      </p>
                      <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">{n.message}</p>
                      <p className="mt-1 flex items-center gap-3 text-xs text-slate-400">
                        {formatRelative(n.created_at)}
                        {n.link && <Link to={n.link} onClick={() => markRead(n)} className="inline-flex items-center gap-0.5 font-medium text-brand-600 dark:text-accent-400">Open <ArrowRight className="size-3" aria-hidden="true" /></Link>}
                        {!n.is_read && <button type="button" onClick={() => markRead(n)} className="font-medium text-slate-500 hover:text-slate-700 dark:hover:text-slate-200">Mark read</button>}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon-sm" onClick={() => remove(n)} aria-label="Delete notification" className="opacity-60 group-hover:opacity-100"><Trash2 className="size-4" aria-hidden="true" /></Button>
                  </li>
                );
              })}
            </ul>
            <Pagination page={data.meta.page} pages={data.meta.pages} total={data.meta.total} label="notifications" onChange={(page) => setFilter((f) => ({ ...f, page }))} />
          </>
        )}
      </Card>
    </>
  );
}
