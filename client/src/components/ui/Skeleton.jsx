import { cn } from '../../utils/cn.js';

export function Skeleton({ className }) {
  return <div aria-hidden="true" className={cn('animate-pulse rounded-lg bg-slate-200/80 dark:bg-white/[0.06]', className)} />;
}
