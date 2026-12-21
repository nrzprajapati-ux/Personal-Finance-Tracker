import { useCallback } from 'react';
import { motion } from 'framer-motion';
import { cn } from '../../utils/cn.js';

const ease = [0.22, 1, 0.36, 1];

/** Frosted glass card that rises into view, lifts on hover and carries a cursor-tracking copper glow. */
export function Card({ className, children, delay = 0, as = 'section', lift = true, onPointerMove, ...props }) {
  const MotionTag = motion[as] ?? motion.section;
  const track = useCallback((e) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
    onPointerMove?.(e);
  }, [onPointerMove]);

  return (
    <MotionTag
      initial={{ opacity: 0, y: 22, scale: 0.98, filter: 'blur(6px)' }}
      whileInView={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
      viewport={{ once: true, margin: '0px 0px -40px 0px' }}
      whileHover={lift ? { y: -3, transition: { type: 'spring', stiffness: 300, damping: 22 } } : undefined}
      transition={{ duration: 0.6, delay, ease }}
      onPointerMove={track}
      className={cn(
        'glass glow-border group/card relative rounded-[var(--radius-card)] transition-shadow duration-500 hover:shadow-[var(--shadow-lift)]',
        className,
      )}
      {...props}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-500 group-hover/card:opacity-100"
        style={{ background: 'radial-gradient(420px circle at var(--mx, 50%) var(--my, 0%), rgb(184 115 79 / 0.09), transparent 60%)' }}
      />
      {children}
    </MotionTag>
  );
}

export function CardHeader({ title, description, action, icon: Icon }) {
  return (
    <div className="relative flex items-start justify-between gap-4 px-5 pt-5">
      <div className="flex items-start gap-3">
        {Icon && (
          <motion.span
            whileHover={{ rotate: -8, scale: 1.08 }}
            transition={{ type: 'spring', stiffness: 400, damping: 14 }}
            className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-50 to-brand-100 text-brand-600 ring-1 ring-brand-200/60 dark:from-brand-500/15 dark:to-brand-500/5 dark:text-accent-400 dark:ring-brand-400/20"
          >
            <Icon className="size-[18px]" aria-hidden="true" />
          </motion.span>
        )}
        <div>
          <h2 className="font-display text-[15px] font-semibold text-navy dark:text-white">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
