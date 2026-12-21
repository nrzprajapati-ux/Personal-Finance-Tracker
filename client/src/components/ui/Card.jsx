import { motion } from 'framer-motion';
import { cn } from '../../utils/cn.js';

export function Card({ className, children, delay = 0, as = 'section', ...props }) {
  const MotionTag = motion[as] ?? motion.section;
  return (
    <MotionTag
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.22, 1, 0.36, 1] }}
      className={cn(
        'rounded-[var(--radius-card)] border border-slate-200/80 bg-white shadow-[var(--shadow-card)]',
        'dark:border-white/[0.06] dark:bg-ink-850/70 dark:shadow-none dark:backdrop-blur-xl',
        className,
      )}
      {...props}
    >
      {children}
    </MotionTag>
  );
}

export function CardHeader({ title, description, action, icon: Icon }) {
  return (
    <div className="flex items-start justify-between gap-4 px-5 pt-5">
      <div className="flex items-start gap-3">
        {Icon && (
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400">
            <Icon className="size-[18px]" aria-hidden="true" />
          </span>
        )}
        <div>
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{title}</h2>
          {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}
