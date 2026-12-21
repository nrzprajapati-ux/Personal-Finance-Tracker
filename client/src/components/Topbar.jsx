import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bell, LogOut, Menu, Settings, CheckCheck } from 'lucide-react';
import { ThemeToggle } from './ThemeToggle.jsx';
import { allNavItems } from '../routes/navigation.js';
import { useAuth } from '../hooks/useAuth.js';
import { notificationApi } from '../services/financeService.js';
import { formatRelative } from '../utils/format.js';
import { cn } from '../utils/cn.js';

const severityDot = { info: 'bg-brand-500', warning: 'bg-amber-500', danger: 'bg-rose-500', success: 'bg-emerald-500' };

function useDismiss(open, setOpen, ref) {
  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, setOpen, ref]);
}

function NotificationBell({ unread, onChanged }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState(null);
  const ref = useRef(null);
  const navigate = useNavigate();
  useDismiss(open, setOpen, ref);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) notificationApi.list({ limit: 6 }).then((r) => setItems(r.data)).catch(() => setItems([]));
  };
  const openItem = async (n) => {
    setOpen(false);
    if (!n.is_read) { await notificationApi.markRead(n.id).catch(() => {}); onChanged(); }
    navigate(n.link || '/notifications');
  };
  const readAll = async () => {
    await notificationApi.markAllRead();
    setItems((list) => list?.map((n) => ({ ...n, is_read: true })));
    onChanged();
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button" onClick={toggle} aria-expanded={open} aria-haspopup="true"
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        className="relative grid size-9 place-items-center rounded-xl text-slate-600 hover:bg-slate-200/60 dark:text-slate-300 dark:hover:bg-white/5"
      >
        <Bell className="size-5" aria-hidden="true" />
        {unread > 0 && (
          <span className="absolute right-1 top-1 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold leading-4 text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-white/10 dark:bg-ink-850"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-white/[0.06]">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Notifications</p>
              {unread > 0 && (
                <button type="button" onClick={readAll} className="inline-flex items-center gap-1 text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">
                  <CheckCheck className="size-3.5" aria-hidden="true" /> Mark all read
                </button>
              )}
            </div>
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto dark:divide-white/[0.05]">
              {items === null && <li className="px-4 py-6 text-center text-sm text-slate-500">Loading…</li>}
              {items?.length === 0 && <li className="px-4 py-6 text-center text-sm text-slate-500">You're all caught up.</li>}
              {items?.map((n) => (
                <li key={n.id}>
                  <button type="button" onClick={() => openItem(n)} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-white/[0.03]">
                    <span className={cn('mt-1.5 size-2 shrink-0 rounded-full', n.is_read ? 'bg-transparent' : severityDot[n.severity])} />
                    <span className="min-w-0">
                      <span className={cn('block truncate text-sm', n.is_read ? 'text-slate-600 dark:text-slate-300' : 'font-medium text-slate-900 dark:text-white')}>{n.title}</span>
                      <span className="mt-0.5 line-clamp-2 block text-xs text-slate-500 dark:text-slate-400">{n.message}</span>
                      <span className="mt-1 block text-[11px] text-slate-400">{formatRelative(n.created_at)}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link to="/notifications" onClick={() => setOpen(false)} className="block border-t border-slate-100 px-4 py-2.5 text-center text-xs font-medium text-brand-600 hover:bg-slate-50 dark:border-white/[0.06] dark:text-accent-400 dark:hover:bg-white/[0.03]">
              View all notifications
            </Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function UserMenu() {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const navigate = useNavigate();
  useDismiss(open, setOpen, ref);
  const initials = user?.name?.split(/\s+/).map((p) => p[0]).slice(0, 2).join('').toUpperCase();

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true" aria-label="Account menu"
        className="flex items-center gap-2 rounded-xl p-1 pr-2 hover:bg-slate-200/60 dark:hover:bg-white/5">
        <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-accent-500 text-xs font-semibold text-white">{initials}</span>
        <span className="hidden max-w-32 truncate text-sm font-medium text-slate-700 md:block dark:text-slate-200">{user?.name}</span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}
            className="absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-white/10 dark:bg-ink-850"
          >
            <div className="px-3 py-2.5">
              <p className="truncate text-sm font-medium text-slate-900 dark:text-white">{user?.name}</p>
              <p className="truncate text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
              {user?.role === 'admin' && <span className="mt-1.5 inline-block rounded-md bg-brand-50 px-1.5 py-0.5 text-[10px] font-semibold text-brand-700 dark:bg-brand-500/10 dark:text-brand-300">ADMIN</span>}
            </div>
            <div className="my-1 h-px bg-slate-100 dark:bg-white/[0.06]" />
            <Link to="/settings" onClick={() => setOpen(false)} className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/5">
              <Settings className="size-4" aria-hidden="true" /> Settings
            </Link>
            <button type="button" onClick={async () => { await logout(); navigate('/login'); }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-500/10">
              <LogOut className="size-4" aria-hidden="true" /> Sign out
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Topbar({ onOpenMobileNav, unread, onNotificationsChanged }) {
  const { pathname } = useLocation();
  const current = allNavItems.find((i) => pathname.startsWith(i.to));

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-slate-200/80 bg-slate-50/80 px-4 backdrop-blur-xl sm:px-6 dark:border-white/[0.06] dark:bg-ink-950/70">
      <button
        type="button"
        onClick={onOpenMobileNav}
        className="grid size-9 place-items-center rounded-xl text-slate-600 hover:bg-slate-200/60 lg:hidden dark:text-slate-300 dark:hover:bg-white/5"
        aria-label="Open navigation"
      >
        <Menu className="size-5" aria-hidden="true" />
      </button>
      <p className="truncate text-sm font-medium text-slate-500 dark:text-slate-400">{current?.label ?? 'Finance Tracker'}</p>
      <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
        <div className="hidden sm:block"><ThemeToggle /></div>
        <NotificationBell unread={unread} onChanged={onNotificationsChanged} />
        <UserMenu />
      </div>
    </header>
  );
}
