import { useEffect, useState } from 'react';
import { animate, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { Card } from './Card.jsx';
import { cn } from '../../utils/cn.js';

/**
 * Animates from 0 to the final value, then renders the exact formatted string
 * (the animation uses a float only for the intermediate frames).
 */
export function CountUp({ value, format }) {
  const reduce = useReducedMotion();
  const target = Number(value) || 0;
  const [display, setDisplay] = useState(reduce ? null : 0);
  useEffect(() => {
    if (reduce) return undefined;
    const controls = animate(0, target, {
      duration: 0.9, ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
      onComplete: () => setDisplay(null),
    });
    return () => controls.stop();
  }, [target, reduce]);
  return <>{display === null ? format(value) : format((Math.round(display * 100) / 100).toFixed(2))}</>;
}

export function StatCard({ label, value, format, icon: Icon, change, invertChange = false, hint, tone = 'brand', delay = 0 }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400',
    income: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400',
    expense: 'bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-400',
    accent: 'bg-teal-50 text-teal-600 dark:bg-teal-500/10 dark:text-teal-400',
  };
  const hasChange = change !== null && change !== undefined && Number.isFinite(change);
  const good = hasChange && (invertChange ? change <= 0 : change >= 0);
  return (
    <Card delay={delay} className="p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-slate-500 dark:text-slate-400">{label}</p>
        {Icon && <span className={cn('grid size-9 place-items-center rounded-xl', tones[tone])}><Icon className="size-[18px]" aria-hidden="true" /></span>}
      </div>
      <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-slate-900 tabular-nums dark:text-white">
        <CountUp value={value} format={format} />
      </p>
      <div className="mt-1.5 flex items-center gap-2 text-xs">
        {hasChange && (
          <span className={cn('inline-flex items-center gap-0.5 font-medium', good ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400')}>
            {change >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : <ArrowDownRight className="size-3.5" aria-hidden="true" />}
            {Math.abs(change).toFixed(1)}%
          </span>
        )}
        {hint && <span className="text-slate-500 dark:text-slate-400">{hint}</span>}
      </div>
    </Card>
  );
}
