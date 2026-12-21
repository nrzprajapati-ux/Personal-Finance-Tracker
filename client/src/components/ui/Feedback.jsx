import { AlertTriangle, ChevronLeft, ChevronRight, LoaderCircle, RefreshCw } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from './Button.jsx';
import { Skeleton } from './Skeleton.jsx';
import { cn } from '../../utils/cn.js';

export function EmptyState({ icon: Icon, title, message, action, className }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      {Icon && (
        <motion.span
          initial={{ scale: 0.6, opacity: 0, rotate: -12 }} animate={{ scale: 1, opacity: 1, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="relative grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-white to-slate-100 text-brand-500 shadow-[var(--shadow-card)] ring-1 ring-white dark:from-white/10 dark:to-white/[0.02] dark:text-accent-400 dark:ring-white/10"
        >
          <span aria-hidden="true" className="absolute inset-0 animate-ping rounded-2xl bg-brand-500/10 [animation-duration:2.6s]" />
          <Icon className="relative size-6 animate-float" aria-hidden="true" />
        </motion.span>
      )}
      <h3 className="mt-4 font-display text-[15px] font-semibold text-navy dark:text-white">{title}</h3>
      {message && <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ error, onRetry, className }) {
  return (
    <div role="alert" className={cn('flex flex-col items-center px-6 py-12 text-center', className)}>
      <span className="grid size-12 place-items-center rounded-2xl bg-rose-50 text-rose-500 dark:bg-rose-500/10">
        <AlertTriangle className="size-6" aria-hidden="true" />
      </span>
      <h3 className="mt-4 text-sm font-semibold text-slate-900 dark:text-white">Something went wrong</h3>
      <p className="mt-1 max-w-sm text-sm text-slate-500 dark:text-slate-400">{error?.message || 'Please try again.'}</p>
      {onRetry && <Button variant="secondary" className="mt-5" icon={RefreshCw} onClick={onRetry}>Try again</Button>}
    </div>
  );
}

export function Spinner({ className, label = 'Loading' }) {
  return (
    <span role="status" className={cn('inline-flex items-center gap-2 text-sm text-slate-500', className)}>
      <LoaderCircle className="size-5 animate-spin text-brand-500" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export function PageLoader() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-8 w-56" />
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}
      </div>
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

export function Pagination({ page, pages, total, onChange, label = 'results' }) {
  if (!pages || pages <= 1) return total ? <p className="px-5 py-3 text-xs text-slate-500 dark:text-slate-400">{total} {label}</p> : null;
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 dark:border-white/[0.06]">
      <p className="text-xs text-slate-500 dark:text-slate-400">Page {page} of {pages} · {total} {label}</p>
      <div className="flex gap-1.5">
        <Button variant="secondary" size="icon-sm" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page">
          <ChevronLeft className="size-4" aria-hidden="true" />
        </Button>
        <Button variant="secondary" size="icon-sm" onClick={() => onChange(page + 1)} disabled={page >= pages} aria-label="Next page">
          <ChevronRight className="size-4" aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}

export function Disclaimer({ className }) {
  return (
    <p className={cn('text-xs text-slate-500 dark:text-slate-400', className)}>
      <strong className="font-semibold">Informational only. Not financial advice.</strong> Figures are estimates based on your recorded data.
    </p>
  );
}
