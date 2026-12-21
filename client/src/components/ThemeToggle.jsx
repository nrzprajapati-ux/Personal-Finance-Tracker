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
    <div role="radiogroup" aria-label="Colour theme" className="flex items-center rounded-xl border border-slate-200 bg-slate-100/70 p-0.5 dark:border-white/10 dark:bg-white/5">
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
              'grid size-8 place-items-center rounded-[10px] transition-colors',
              active
                ? 'bg-white text-slate-900 shadow-sm dark:bg-ink-700 dark:text-white'
                : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white',
            )}
          >
            <Icon className="size-4" aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}
