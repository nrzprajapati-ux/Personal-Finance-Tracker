import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Users, UserCheck, UserX, Shield, Search, Database, Activity, ScrollText, LogIn, ShieldAlert } from 'lucide-react';
import { PageHeader } from '../components/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Button } from '../components/ui/Button.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { StatusDot } from '../components/ui/StatusDot.jsx';
import { ConfirmDialog } from '../components/ui/Modal.jsx';
import { inputClass } from '../components/ui/Form.jsx';
import { SelectMenu } from '../components/ui/SelectMenu.jsx';
import { EmptyState, ErrorState, PageLoader, Pagination } from '../components/ui/Feedback.jsx';
import { ChartTooltip, useChartTheme } from '../components/charts.jsx';
import { adminApi } from '../services/financeService.js';
import { useApi, useAuth, useToast } from '../hooks/useAuth.js';
import { formatDate, formatDuration, formatMonth, formatRelative } from '../utils/format.js';
import { cn } from '../utils/cn.js';

function Stat({ icon: Icon, label, value, tone = 'brand' }) {
  const tones = { brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400', ok: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    bad: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400', accent: 'bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-400' };
  return (
    <Card className="flex items-center gap-4 p-5">
      <span className={cn('grid size-11 place-items-center rounded-xl', tones[tone])}><Icon className="size-5" aria-hidden="true" /></span>
      <div><p className="text-sm text-slate-500 dark:text-slate-400">{label}</p><p className="text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">{value}</p></div>
    </Card>
  );
}

export default function AdminPage() {
  const { user: me } = useAuth();
  const toast = useToast();
  const chart = useChartTheme();
  const stats = useApi(() => adminApi.stats(), []);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState({ q: '', status: '', role: '', page: 1 });
  const users = useApi(() => adminApi.users({ ...query, limit: 10 }), [query.q, query.status, query.role, query.page]);
  const [auditPage, setAuditPage] = useState(1);
  const audit = useApi(() => adminApi.audit({ page: auditPage, limit: 10 }), [auditPage]);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => {
    const t = setTimeout(() => setQuery((x) => (x.q === q.trim() ? x : { ...x, q: q.trim(), page: 1 })), 300);
    return () => clearTimeout(t);
  }, [q]);

  if (!stats.data && stats.loading) return <PageLoader />;
  if (!stats.data && stats.error) return <ErrorState error={stats.error} onRetry={stats.reload} />;
  const s = stats.data;
  const signups = s.signups_by_month.map((m) => ({ label: formatMonth(m.month, 'short'), count: m.count }));

  const apply = async () => {
    const { user, action } = confirm;
    try {
      if (action === 'role') await adminApi.setRole(user.id, user.role === 'admin' ? 'user' : 'admin');
      else await adminApi.setStatus(user.id, user.status === 'active' ? 'disabled' : 'active');
      toast.success('User updated');
      users.reload(); stats.reload(); audit.reload();
    } catch (err) { toast.error(err.message); }
  };

  return (
    <>
      <PageHeader eyebrow="Administration" title="Admin panel" description="Manage user accounts and monitor the system. Users' financial records are never visible here." />

      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        <Stat icon={Users} label="Total users" value={s.users.total} />
        <Stat icon={UserCheck} label="Active" value={s.users.active} tone="ok" />
        <Stat icon={UserX} label="Disabled" value={s.users.disabled} tone="bad" />
        <Stat icon={Activity} label="Active last 7 days" value={s.users.active_7d} tone="accent" />
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="New sign-ups" description="Last 12 months" />
          <div className="h-56 px-2 pb-4 pt-4">
            {signups.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={signups} margin={{ top: 4, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke={chart.grid} />
                  <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fill: chart.axis, fontSize: 11 }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={32} tick={{ fill: chart.axis, fontSize: 11 }} />
                  <Tooltip cursor={{ fill: chart.cursor }} content={<ChartTooltip />} />
                  <Bar dataKey="count" name="Sign-ups" fill={chart.brand} radius={[6, 6, 0, 0]} maxBarSize={32} />
                </BarChart>
              </ResponsiveContainer>
            ) : <EmptyState icon={Users} title="No sign-ups in this period" />}
          </div>
        </Card>
        <Card>
          <CardHeader icon={Database} title="System health" />
          <dl className="divide-y divide-slate-100 px-5 pb-3 pt-2 text-sm dark:divide-white/[0.05]">
            {[
              ['Database', <span key="db" className="inline-flex items-center gap-2"><StatusDot status={s.system.database.status === 'connected' ? 'ok' : 'down'} />{s.system.database.status}</span>],
              ['DB latency', s.system.database.latencyMs !== undefined ? `${s.system.database.latencyMs} ms` : '—'],
              ['Environment', <Badge key="env" tone="brand">{s.system.environment}</Badge>],
              ['Uptime', formatDuration(s.system.uptime_seconds)], ['Memory', `${s.system.memory_mb} MB`], ['Node.js', s.system.node],
              ['Logins (7 d)', <span key="l" className="inline-flex items-center gap-1"><LogIn className="size-3.5" aria-hidden="true" />{s.security.logins_7d}</span>],
              ['Failed logins (7 d)', <span key="f" className={cn('inline-flex items-center gap-1', s.security.failed_logins_7d > 10 && 'text-rose-600')}><ShieldAlert className="size-3.5" aria-hidden="true" />{s.security.failed_logins_7d}</span>],
            ].map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-2.5"><dt className="text-slate-500 dark:text-slate-400">{k}</dt><dd className="font-medium text-slate-800 dark:text-slate-100">{v}</dd></div>)}
          </dl>
        </Card>
      </div>

      <Card className="mt-5">
        <CardHeader icon={Users} title="Users" />
        <div className="flex flex-col gap-3 px-5 pt-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or email" aria-label="Search users" className={cn(inputClass, 'pl-10')} />
          </div>
          <SelectMenu aria-label="Status" value={query.status} onChange={(e) => setQuery((x) => ({ ...x, status: e.target.value, page: 1 }))} className="sm:w-40">
            <option value="">Any status</option><option value="active">Active</option><option value="disabled">Disabled</option>
          </SelectMenu>
          <SelectMenu aria-label="Role" value={query.role} onChange={(e) => setQuery((x) => ({ ...x, role: e.target.value, page: 1 }))} className="sm:w-36">
            <option value="">Any role</option><option value="user">Users</option><option value="admin">Admins</option>
          </SelectMenu>
        </div>
        {users.data && (
          <>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[720px] text-sm">
                <thead><tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wide text-slate-500 dark:border-white/[0.06] dark:text-slate-400">
                  <th className="px-5 py-3">User</th><th className="px-3 py-3">Role</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Last login</th><th className="px-3 py-3">Joined</th><th className="px-5 py-3 text-right">Actions</th>
                </tr></thead>
                <tbody className="divide-y divide-slate-100 dark:divide-white/[0.05]">
                  {users.data.data.map((u) => (
                    <tr key={u.id}>
                      <td className="px-5 py-3"><p className="font-medium text-slate-800 dark:text-slate-100">{u.name}{u.id === me.id && <span className="ml-1.5 text-xs text-slate-400">(you)</span>}</p><p className="text-xs text-slate-500 dark:text-slate-400">{u.email}</p></td>
                      <td className="px-3 py-3"><Badge tone={u.role === 'admin' ? 'brand' : 'neutral'}>{u.role === 'admin' && <Shield className="size-3" aria-hidden="true" />}{u.role}</Badge></td>
                      <td className="px-3 py-3"><Badge tone={u.status === 'active' ? 'success' : 'danger'}>{u.status}</Badge></td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{u.last_login_at ? formatRelative(u.last_login_at) : 'Never'}</td>
                      <td className="px-3 py-3 text-slate-600 dark:text-slate-300">{formatDate(u.created_at.slice(0, 10))}</td>
                      <td className="px-5 py-3">
                        {u.id !== me.id && (
                          <div className="flex justify-end gap-1.5">
                            <Button size="sm" variant="secondary" onClick={() => setConfirm({ user: u, action: 'role' })}>{u.role === 'admin' ? 'Make user' : 'Make admin'}</Button>
                            {u.role === 'user' && <Button size="sm" variant={u.status === 'active' ? 'danger-ghost' : 'secondary'} onClick={() => setConfirm({ user: u, action: 'status' })}>{u.status === 'active' ? 'Disable' : 'Enable'}</Button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {users.data.data.length === 0 && <EmptyState icon={Users} title="No users match" />}
            </div>
            <Pagination page={users.data.meta.page} pages={users.data.meta.pages} total={users.data.meta.total} label="users" onChange={(page) => setQuery((x) => ({ ...x, page }))} />
          </>
        )}
      </Card>

      <Card className="mt-5">
        <CardHeader icon={ScrollText} title="Audit log" description="Sign-ins, password changes and admin actions" />
        {audit.data && (
          <>
            <ul className="mt-2 divide-y divide-slate-100 dark:divide-white/[0.05]">
              {audit.data.data.map((a) => (
                <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 py-2.5 text-sm">
                  <code className={cn('rounded-md px-1.5 py-0.5 font-mono text-xs', a.action.includes('failed') || a.action.includes('blocked') ? 'bg-rose-50 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300' : 'bg-slate-100 text-slate-700 dark:bg-white/5 dark:text-slate-300')}>{a.action}</code>
                  <span className="text-slate-700 dark:text-slate-200">{a.user_name ?? 'Unknown / deleted user'}</span>
                  {a.entity_type && <span className="text-xs text-slate-400">→ {a.entity_type} #{a.entity_id}</span>}
                  <span className="ml-auto text-xs text-slate-400">{a.ip_address ?? ''} · {formatRelative(a.created_at)}</span>
                </li>
              ))}
            </ul>
            <Pagination page={audit.data.meta.page} pages={audit.data.meta.pages} total={audit.data.meta.total} label="events" onChange={setAuditPage} />
          </>
        )}
      </Card>

      <ConfirmDialog open={!!confirm} onClose={() => setConfirm(null)} onConfirm={apply} tone={confirm?.action === 'status' && confirm.user.status === 'active' ? 'danger' : 'primary'}
        title={confirm?.action === 'role' ? 'Change role?' : confirm?.user.status === 'active' ? 'Disable user?' : 'Enable user?'}
        confirmLabel="Confirm"
        message={confirm?.action === 'role'
          ? `${confirm.user.name} will become ${confirm.user.role === 'admin' ? 'a regular user' : 'an administrator'}.`
          : confirm?.user.status === 'active' ? `${confirm?.user.name} will be signed out and unable to log in until re-enabled. Their data is kept.` : `${confirm?.user.name} will be able to sign in again.`} />
    </>
  );
}
