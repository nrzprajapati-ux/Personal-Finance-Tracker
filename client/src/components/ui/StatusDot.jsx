import { cn } from '../../utils/cn.js';

const colors = { ok: 'bg-emerald-500', warn: 'bg-amber-500', down: 'bg-rose-500', idle: 'bg-slate-400' };

export function StatusDot({ status = 'idle', pulse = false }) {
  return (
    <span className="relative inline-flex size-2.5" aria-hidden="true">
      {pulse && <span className={cn('absolute inset-0 animate-ping rounded-full opacity-60', colors[status])} />}
      <span className={cn('relative inline-flex size-2.5 rounded-full', colors[status])} />
    </span>
  );
}
