import { motion } from 'framer-motion';
import { cn } from '../../utils/cn.js';

export function toneFor(percent, threshold = 80) {
  const p = Number(percent);
  if (p >= 100) return 'danger';
  if (p >= threshold) return 'warning';
  return 'ok';
}

const barColors = {
  ok: 'bg-gradient-to-r from-brand-600 via-brand-500 to-accent-400',
  warning: 'bg-amber-500',
  danger: 'bg-rose-500',
  success: 'bg-emerald-500',
};

export function ProgressBar({ percent, tone = 'ok', className, label }) {
  const width = Math.min(100, Math.max(0, Number(percent) || 0));
  return (
    <div
      role="progressbar" aria-valuenow={Math.round(Number(percent) || 0)} aria-valuemin={0} aria-valuemax={100} aria-label={label}
      className={cn('h-2 w-full overflow-hidden rounded-full bg-slate-200/70 dark:bg-white/[0.06]', className)}
    >
      <motion.div
        className={cn('relative h-full overflow-hidden rounded-full', barColors[tone])}
        initial={{ width: 0 }} animate={{ width: `${width}%` }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }}
      >
        <span aria-hidden="true" className="absolute inset-0 animate-shimmer bg-gradient-to-r from-transparent via-white/40 to-transparent" />
      </motion.div>
    </div>
  );
}

/** Circular progress ring (goals, health score). */
export function ProgressRing({ percent, size = 88, stroke = 8, color = '#B8734F', children, label }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const p = Math.min(100, Math.max(0, Number(percent) || 0));
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }} role="img" aria-label={label ?? `${Math.round(p)}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} className="stroke-slate-100 dark:stroke-white/[0.06]" />
        <motion.circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} strokeLinecap="round" stroke={color}
          strokeDasharray={c} initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c - (p / 100) * c }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
      </svg>
      <motion.div className="absolute inset-0 grid place-items-center" initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.4, type: 'spring', stiffness: 260, damping: 18 }}>{children}</motion.div>
    </div>
  );
}
