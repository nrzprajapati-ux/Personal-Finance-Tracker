import { cn } from '../../utils/cn.js';

export function Skeleton({ className }) {
  return (
    <div aria-hidden="true" className={cn('relative overflow-hidden rounded-lg bg-slate-200/60 dark:bg-white/[0.05]', className)}>
      <span className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/60 to-transparent dark:via-white/[0.06]" />
    </div>
  );
}
