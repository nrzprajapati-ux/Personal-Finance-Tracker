import { motion } from 'framer-motion';
import { LoaderCircle } from 'lucide-react';
import { cn } from '../../utils/cn.js';

const variants = {
  primary:
    'relative overflow-hidden bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_8px_20px_-8px_rgb(184_115_79/0.7)] ' +
    'hover:shadow-[0_1px_0_rgb(255_255_255/0.25)_inset,0_12px_28px_-8px_rgb(184_115_79/0.85)] hover:brightness-[1.06] disabled:from-brand-500/60 disabled:to-brand-600/60',
  secondary:
    'border border-slate-200/90 bg-white/60 text-slate-700 shadow-sm backdrop-blur-md hover:border-brand-300 hover:bg-white/90 hover:text-navy ' +
    'dark:border-white/10 dark:bg-white/[0.05] dark:text-slate-200 dark:hover:border-brand-400/40 dark:hover:bg-white/10',
  ghost: 'text-slate-600 hover:bg-slate-200/50 hover:text-navy dark:text-slate-300 dark:hover:bg-white/[0.06] dark:hover:text-white',
  danger: 'bg-gradient-to-b from-rose-600 to-rose-700 text-white shadow-[0_8px_20px_-8px_rgb(225_29_72/0.6)] hover:brightness-110 disabled:opacity-60',
  'danger-ghost': 'text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10',
};
const sizes = {
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  md: 'h-10 gap-2 rounded-xl px-4 text-sm',
  icon: 'size-9 justify-center rounded-xl',
  'icon-sm': 'size-8 justify-center rounded-lg',
};

export function Button({ variant = 'primary', size = 'md', loading = false, icon: Icon, className, children, disabled, type = 'button', ...props }) {
  const inactive = disabled || loading;
  return (
    <motion.button
      type={type}
      disabled={inactive}
      whileHover={inactive ? undefined : { y: -1 }}
      whileTap={inactive ? undefined : { scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 26 }}
      className={cn(
        'group/btn inline-flex shrink-0 items-center font-medium transition-[background-color,border-color,color,box-shadow,filter] duration-300 disabled:cursor-not-allowed disabled:opacity-70',
        variants[variant], sizes[size], className,
      )}
      {...props}
    >
      {variant === 'primary' && (
        <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/3 -translate-x-[120%] bg-gradient-to-r from-transparent via-white/35 to-transparent group-hover/btn:animate-sheen" />
      )}
      {loading
        ? <LoaderCircle className="relative size-4 animate-spin" aria-hidden="true" />
        : Icon && <Icon className="relative size-4 transition-transform duration-300 group-hover/btn:scale-110" aria-hidden="true" />}
      {children}
    </motion.button>
  );
}
