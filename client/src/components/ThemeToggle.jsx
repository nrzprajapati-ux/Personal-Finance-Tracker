import { motion } from 'framer-motion';
import { Monitor, Moon, Sun } from 'lucide-react';
import { useTheme } from '../hooks/useTheme.js';
import { useAuth } from '../hooks/useAuth.js';
import { cn } from '../utils/cn.js';

const options = [
  { value: 'light', label: 'Light theme', icon: Sun },
  { value: 'dark', label: 'Dark theme', icon: Moon },
  { value: 'system', label: 'Use system theme', icon: Monitor },
];

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const { user, updateProfile } = useAuth();
  const choose = (value) => {
    setTheme(value);
    if (user && user.theme !== value) updateProfile({ theme: value }).catch(() => {}); // remember per account
  };
  return (
    <div role="radiogroup" aria-label="Colour theme" className="flex items-center rounded-xl border border-white/70 bg-white/40 p-0.5 backdrop-blur-md dark:border-white/10 dark:bg-white/5">
      {options.map(({ value, label, icon: Icon }) => {
        const active = theme === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={label}
            title={label}
            onClick={() => choose(value)}
            className={cn(
              'relative grid size-8 place-items-center rounded-[10px] transition-colors',
              active ? 'text-brand-600 dark:text-accent-400' : 'text-slate-500 hover:text-navy dark:text-slate-400 dark:hover:text-white',
            )}
          >
            {active && (
              <motion.span
                layoutId="theme-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                className="absolute inset-0 rounded-[10px] bg-white shadow-sm dark:bg-ink-700"
              />
            )}
            <motion.span
              className="relative"
              animate={active ? { rotate: [0, -25, 0], scale: [1, 1.2, 1] } : { rotate: 0, scale: 1 }}
              transition={{ duration: 0.5 }}
            >
              <Icon className="size-4" aria-hidden="true" />
            </motion.span>
          </button>
        );
      })}
    </div>
  );
}
