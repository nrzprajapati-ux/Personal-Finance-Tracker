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
      className="relative flex h-full flex-col border-r border-white/60 bg-white/45 shadow-[8px_0_40px_-24px_rgb(24_32_47/0.25)] backdrop-blur-2xl backdrop-saturate-150 dark:border-white/[0.06] dark:bg-ink-900/55"
      aria-label="Main navigation"
    >
      <div className={cn('flex h-16 items-center gap-3 px-5', compact && 'justify-center px-0')}>
        <motion.span
          whileHover={{ rotate: 12, scale: 1.08 }}
          transition={{ type: 'spring', stiffness: 400, damping: 12 }}
          className="relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-navy via-slate-700 to-navy text-accent-400 shadow-[var(--shadow-glow)] ring-1 ring-brand-500/40"
        >
          <span aria-hidden="true" className="absolute inset-0 animate-spin-slow bg-[conic-gradient(from_0deg,transparent,rgb(184_115_79/0.55),transparent_40%)]" />
          <span aria-hidden="true" className="absolute inset-[2px] rounded-[10px] bg-navy" />
          <TrendingUp className="relative size-5" aria-hidden="true" />
        </motion.span>
        {!compact && (
          <div className="min-w-0">
            <p className="truncate font-display text-[15px] font-bold tracking-tight text-navy dark:text-white">Finance Tracker</p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">Personal finance, clearly</p>
          </div>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4">
        {sections.map((section, si) => (
          <motion.div
            key={section.label}
            initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.4, delay: 0.05 + si * 0.08, ease: [0.22, 1, 0.36, 1] }}
          >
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
                        'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors duration-300',
                        compact && 'justify-center px-0',
                        isActive
                          ? 'text-navy dark:text-white'
                          : 'text-slate-600 hover:bg-white/50 hover:text-navy dark:text-slate-400 dark:hover:bg-white/[0.04] dark:hover:text-white',
                      )}
                    >
                      {({ isActive }) => (
                        <>
                          {isActive && (
                            <motion.span
                              layoutId={mobile ? 'nav-pill-m' : 'nav-pill'}
                              transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                              className="absolute inset-0 rounded-xl border border-white/80 bg-gradient-to-r from-white/90 to-white/50 shadow-[0_6px_18px_-8px_rgb(24_32_47/0.25)] dark:border-white/[0.08] dark:from-white/[0.09] dark:to-white/[0.03] dark:shadow-none"
                            >
                              <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-gradient-to-b from-brand-400 to-brand-600 shadow-[0_0_12px_rgb(184_115_79/0.8)]" />
                            </motion.span>
                          )}
                          <span className="relative transition-transform duration-300 group-hover:scale-110">
                            <Icon className={cn('size-[18px] shrink-0', isActive ? 'text-brand-600 dark:text-accent-400' : 'opacity-80')} aria-hidden="true" />
                            {compact && count > 0 && <span className="absolute -right-1 -top-1 size-2 animate-pulse rounded-full bg-brand-500" />}
                          </span>
                          {!compact && <span className="relative flex-1 truncate transition-transform duration-300 group-hover:translate-x-0.5">{label}</span>}
                          {!compact && count > 0 && (
                            <span className="relative rounded-full bg-brand-500 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white">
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
          </motion.div>
        ))}
      </nav>

      {!mobile && (
        <div className="border-t border-slate-200/60 p-3 dark:border-white/[0.06]">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!compact}
            className={cn(
              'flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm text-slate-500 transition-colors hover:bg-white/50 hover:text-navy dark:text-slate-400 dark:hover:bg-white/5 dark:hover:text-white',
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
