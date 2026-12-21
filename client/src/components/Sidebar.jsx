import { NavLink } from 'react-router-dom';
import { motion } from 'framer-motion';
import { ChevronsLeft, ChevronsRight, TrendingUp } from 'lucide-react';
import { sectionsFor } from '../routes/navigation.js';
import { useAuth } from '../hooks/useAuth.js';
import { cn } from '../utils/cn.js';

export function Sidebar({ collapsed, onToggleCollapse, onNavigate, mobile = false, unread = 0 }) {
  const { user } = useAuth();
  const compact = collapsed && !mobile;
  const sections = sectionsFor(user?.role ?? 'user');
  return (
    <motion.aside
      animate={{ width: mobile ? 288 : compact ? 76 : 264 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="flex h-full flex-col border-r border-slate-200/80 bg-white/80 backdrop-blur-xl dark:border-white/[0.06] dark:bg-ink-900/80"
      aria-label="Main navigation"
    >
      <div className={cn('flex h-16 items-center gap-3 px-5', compact && 'justify-center px-0')}>
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-600 to-accent-500 text-white shadow-[var(--shadow-glow)]">
          <TrendingUp className="size-5" aria-hidden="true" />
        </span>
        {!compact && (
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white">Finance Tracker</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Personal finance, clearly</p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {sections.map((section) => (
          <div key={section.label}>
            {!compact && (
              <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400 dark:text-slate-500">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon, badge }) => {
                const count = badge === 'unread' ? unread : 0;
                return (
                  <li key={to}>
                    <NavLink
                      to={to}
                      onClick={onNavigate}
                      title={compact ? label : undefined}
                      className={({ isActive }) => cn(
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors',
                        compact && 'justify-center px-0',
                        isActive
                          ? 'bg-brand-50 text-brand-700 dark:bg-brand-500/10 dark:text-white'
                          : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
                      )}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span
                              layoutId={mobile ? 'nav-indicator-m' : 'nav-indicator'}
                              className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gradient-to-b from-brand-500 to-accent-500"
                            />
                          )}
                          <span className="relative">
                            <Icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand-600 dark:text-accent-400' : 'opacity-80')} aria-hidden="true" />
                            {compact && count > 0 && <span className="absolute -right-1 -top-1 size-2 rounded-full bg-rose-500" />}
                          </span>
                          {!compact && <span className="flex-1 truncate">{label}</span>}
                          {!compact && count > 0 && (
                            <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
                              {count > 99 ? '99+' : count}<span className="sr-only"> unread</span>
                            </span>
                          )}
                          {compact && <span className="sr-only">{label}</span>}
                        </>
                      )}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!mobile && (
        <div className="border-t border-slate-200/80 p-3 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!compact}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
              compact && 'justify-center px-0',
            )}
          >
            {compact ? <ChevronsRight className="size-[18px]" aria-hidden="true" /> : <ChevronsLeft className="size-[18px]" aria-hidden="true" />}
            {!compact && <span>Collapse</span>}
          </button>
        </div>
      )}
    </motion.aside>
  );
}
