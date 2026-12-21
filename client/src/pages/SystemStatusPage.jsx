import { useCallback, useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Database, Server, RefreshCw, CheckCircle2, Circle, Layers, AlertTriangle } from 'lucide-react';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Skeleton } from '../components/ui/Skeleton.jsx';
import { StatusDot } from '../components/ui/StatusDot.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { fetchHealth } from '../services/healthService.js';
import { formatDuration } from '../utils/format.js';
const CURRENT_PHASE = 8;

const phases = [
  { n: 0, title: 'Foundation', detail: 'Project setup, schema, seed data, README' },
  { n: 1, title: 'Authentication', detail: 'Register, login, JWT, profiles, categories' },
  { n: 2, title: 'Accounts & transactions', detail: 'CRUD, transfers, search and filters' },
  { n: 3, title: 'Dashboard', detail: 'Summary APIs and financial charts' },
  { n: 4, title: 'Budgets & goals', detail: 'Alerts, savings goals, monthly planner' },
  { n: 5, title: 'Loans & recurring', detail: 'EMI, subscriptions, schedules' },
  { n: 6, title: 'Reports', detail: 'Monthly and custom reports, PDF/CSV' },
  { n: 7, title: 'Insights', detail: 'Health score, anomalies, forecast' },
  { n: 8, title: 'Admin & polish', detail: 'Admin panel, notifications, testing' },
];

const stack = [
  ['Frontend', 'React · Vite · React Router · Tailwind CSS'],
  ['Visuals', 'Recharts · Framer Motion · Lucide icons'],
  ['API', 'Node.js · Express · JWT · bcrypt'],
  ['Database', 'MySQL via mysql2 · DECIMAL(12,2) money'],
];

function Row({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 text-sm">
      <dt className="text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="truncate text-right font-medium text-slate-800 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export default function SystemStatusPage() {
  const [health, setHealth] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const runCheck = useCallback(() => fetchHealth()
    .then((data) => { setHealth(data); setError(null); })
    .catch((err) => { setHealth(null); setError(err.message); })
    .finally(() => setLoading(false)), []);

  // Initial check: state updates happen in promise callbacks, not synchronously in the effect.
  useEffect(() => { runCheck(); }, [runCheck]);

  const load = () => { setLoading(true); runCheck(); };

  const apiStatus = error ? 'down' : health ? 'ok' : 'idle';
  const dbOk = health?.database?.status === 'connected';
  const dbStatus = error ? 'down' : !health ? 'idle' : dbOk ? 'ok' : 'down';

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title="System status"
        description="Live check of the Express API and MySQL connection."
        actions={(
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white/60 backdrop-blur-md px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10"
          >
            <RefreshCw className={`size-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Re-check
          </button>
        )}
      />

      {error && (
        <Card className="mb-6 flex items-start gap-3 border-rose-200 bg-rose-50/70 p-4 dark:border-rose-500/20 dark:bg-rose-500/5" role="alert">
          <AlertTriangle className="mt-0.5 size-5 shrink-0 text-rose-500" aria-hidden="true" />
          <div className="text-sm">
            <p className="font-medium text-rose-800 dark:text-rose-200">{error}</p>
            <p className="mt-1 text-rose-700/80 dark:text-rose-300/70">
              Start the API with <code className="rounded bg-rose-100 px-1 py-0.5 font-mono text-xs dark:bg-rose-500/10">npm run dev</code> in the <code className="rounded bg-rose-100 px-1 py-0.5 font-mono text-xs dark:bg-rose-500/10">server</code> folder.
            </p>
          </div>
        </Card>
      )}

      <div className="grid gap-5 md:grid-cols-2">
        <Card delay={0.05}>
          <CardHeader
            icon={Server}
            title="API server"
            description="Express REST API"
            action={<span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400"><StatusDot status={apiStatus} pulse={apiStatus === 'ok'} />{apiStatus === 'ok' ? 'Online' : apiStatus === 'down' ? 'Offline' : 'Checking'}</span>}
          />
          <dl className="divide-y divide-slate-100 px-5 pb-3 pt-2 dark:divide-white/[0.05]">
            {loading && !health ? (
              [0, 1, 2].map((i) => <div key={i} className="py-3"><Skeleton className="h-4 w-full" /></div>)
            ) : (
              <>
                <Row label="Service">{health?.service ?? '—'}</Row>
                <Row label="Environment">{health ? <Badge tone="brand">{health.environment}</Badge> : '—'}</Row>
                <Row label="Uptime">{health ? formatDuration(health.uptimeSeconds) : '—'}</Row>
              </>
            )}
          </dl>
        </Card>

        <Card delay={0.1}>
          <CardHeader
            icon={Database}
            title="Database"
            description="MySQL connection pool"
            action={<span className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400"><StatusDot status={dbStatus} pulse={dbStatus === 'ok'} />{dbOk ? 'Connected' : dbStatus === 'down' ? 'Unreachable' : 'Checking'}</span>}
          />
          <dl className="divide-y divide-slate-100 px-5 pb-3 pt-2 dark:divide-white/[0.05]">
            {loading && !health ? (
              [0, 1, 2].map((i) => <div key={i} className="py-3"><Skeleton className="h-4 w-full" /></div>)
            ) : (
              <>
                <Row label="Database">{health?.database?.name ?? '—'}</Row>
                <Row label="Server version">{health?.database?.version ?? (health?.database?.error || '—')}</Row>
                <Row label="Latency">{dbOk ? `${health.database.latencyMs} ms` : '—'}</Row>
              </>
            )}
          </dl>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <Card delay={0.15} className="lg:col-span-2">
          <CardHeader title="Build roadmap" description="All phases delivered." />
          <ol className="grid gap-x-6 px-5 pb-5 pt-4 sm:grid-cols-2">
            {phases.map((p, i) => {
              const done = p.n <= CURRENT_PHASE;
              return (
                <motion.li
                  key={p.n}
                  initial={{ opacity: 0, x: -6 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.2 + i * 0.03 }}
                  className="flex gap-3 py-2"
                >
                  {done
                    ? <CheckCircle2 className="mt-0.5 size-[18px] shrink-0 text-accent-500" aria-label="Complete" />
                    : <Circle className="mt-0.5 size-[18px] shrink-0 text-slate-300 dark:text-slate-600" aria-label="Not started" />}
                  <div>
                    <p className={`text-sm font-medium ${done ? 'text-slate-900 dark:text-white' : 'text-slate-600 dark:text-slate-300'}`}>
                      <span className="mr-1.5 font-mono text-xs text-slate-400">P{p.n}</span>{p.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{p.detail}</p>
                  </div>
                </motion.li>
              );
            })}
          </ol>
        </Card>

        <Card delay={0.2}>
          <CardHeader icon={Layers} title="Technology stack" />
          <dl className="space-y-3 px-5 pb-5 pt-4">
            {stack.map(([k, v]) => (
              <div key={k}>
                <dt className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">{k}</dt>
                <dd className="mt-0.5 text-sm text-slate-700 dark:text-slate-200">{v}</dd>
              </div>
            ))}
          </dl>
        </Card>
      </div>
    </>
  );
}
