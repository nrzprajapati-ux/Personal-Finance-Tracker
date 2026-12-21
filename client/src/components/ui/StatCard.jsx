import { useEffect, useState } from 'react';
import { animate, motion, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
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

const tones = {
  brand: { chip: 'from-brand-400 to-brand-600 text-white shadow-[0_8px_18px_-6px_rgb(184_115_79/0.6)]', glow: 'bg-brand-500/25' },
  income: { chip: 'from-emerald-400 to-emerald-600 text-white shadow-[0_8px_18px_-6px_rgb(16_185_129/0.5)]', glow: 'bg-emerald-500/20' },
  expense: { chip: 'from-rose-400 to-rose-600 text-white shadow-[0_8px_18px_-6px_rgb(244_63_94/0.45)]', glow: 'bg-rose-500/20' },
  accent: { chip: 'from-slate-500 to-slate-700 text-white shadow-[0_8px_18px_-6px_rgb(24_32_47/0.5)]', glow: 'bg-slate-500/25' },
};

/** Glass KPI tile with a 3D hover tilt, a floating icon chip and a count-up figure. */
export function StatCard({ label, value, format, icon: Icon, change, invertChange = false, hint, tone = 'brand', delay = 0 }) {
  const reduce = useReducedMotion();
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 200, damping: 18 });
  const sry = useSpring(ry, { stiffness: 200, damping: 18 });
  const t = tones[tone] ?? tones.brand;
  const hasChange = change !== null && change !== undefined && Number.isFinite(change);
  const good = hasChange && (invertChange ? change <= 0 : change >= 0);

  const onMove = (e) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    ry.set(((e.clientX - r.left) / r.width - 0.5) * 8);
    rx.set(-((e.clientY - r.top) / r.height - 0.5) * 8);
  };
  const onLeave = () => { rx.set(0); ry.set(0); };

  return (
    <div style={{ perspective: 900 }}>
      <Card
        delay={delay}
        className="overflow-hidden p-5"
        style={{ rotateX: srx, rotateY: sry, transformStyle: 'preserve-3d' }}
        onPointerMove={onMove}
        onPointerLeave={onLeave}
      >
        <span aria-hidden="true" className={cn('pointer-events-none absolute -right-10 -top-10 size-32 rounded-full blur-2xl transition-transform duration-700 group-hover/card:scale-150', t.glow)} />
        <div className="relative flex items-start justify-between gap-3">
          <p className="text-[13px] font-medium text-slate-500 dark:text-slate-400">{label}</p>
          {Icon && (
            <span className="animate-float" style={{ animationDelay: `${-delay * 4}s` }}>
              <motion.span
                initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 260, damping: 16, delay: delay + 0.15 }}
                className={cn('grid size-10 place-items-center rounded-xl bg-gradient-to-br', t.chip)}
              >
                <Icon className="size-[18px]" aria-hidden="true" />
              </motion.span>
            </span>
          )}
        </div>
        <p className="relative mt-2 truncate font-display text-[26px] font-bold tracking-tight text-navy tabular-nums dark:text-white">
          <CountUp value={value} format={format} />
        </p>
        <div className="relative mt-1.5 flex items-center gap-2 text-xs">
          {hasChange && (
            <motion.span
              initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: delay + 0.4 }}
              className={cn('inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-semibold',
                good ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400' : 'bg-rose-500/10 text-rose-700 dark:text-rose-400')}
            >
              {change >= 0 ? <ArrowUpRight className="size-3.5" aria-hidden="true" /> : <ArrowDownRight className="size-3.5" aria-hidden="true" />}
              {Math.abs(change).toFixed(1)}%
            </motion.span>
          )}
          {hint && <span className="text-slate-500 dark:text-slate-400">{hint}</span>}
        </div>
        <motion.span
          aria-hidden="true"
          className="absolute inset-x-5 bottom-0 h-[2px] origin-left rounded-full bg-gradient-to-r from-brand-500/0 via-brand-500/70 to-brand-500/0"
          initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 1.1, delay: delay + 0.2, ease: [0.22, 1, 0.36, 1] }}
        />
      </Card>
    </div>
  );
}
