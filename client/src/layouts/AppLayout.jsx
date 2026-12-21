import { useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Sidebar } from '../components/Sidebar.jsx';
import { Topbar } from '../components/Topbar.jsx';
import { PageTransition } from '../components/PageTransition.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { notificationApi } from '../services/financeService.js';

export default function AppLayout() {
  const location = useLocation();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [collapsed, setCollapsed] = useLocalStorage('pft-sidebar-collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);

  const refreshUnread = useCallback(() => {
    notificationApi.unreadCount().then((d) => setUnread(d.unread)).catch(() => {});
  }, []);

  // Unread count: on navigation, every 60 s, and when a page reports a change.
  useEffect(() => { refreshUnread(); }, [location.pathname, refreshUnread]);
  useEffect(() => {
    const t = setInterval(refreshUnread, 60_000);
    window.addEventListener('notifications:changed', refreshUnread);
    return () => { clearInterval(t); window.removeEventListener('notifications:changed', refreshUnread); };
  }, [refreshUnread]);

  // Close the drawer with Escape for keyboard users
  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKey = (e) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  return (
    <div className="relative flex min-h-dvh">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 hidden dark:block">
        <div className="absolute -top-40 left-1/3 h-[480px] w-[640px] rounded-full bg-brand-600/10 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[360px] w-[480px] rounded-full bg-accent-500/[0.07] blur-[120px]" />
      </div>

      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:shadow-lg dark:focus:bg-ink-800">
        Skip to content
      </a>

      {isDesktop && (
        <div className="sticky top-0 h-dvh shrink-0">
          <Sidebar collapsed={collapsed} onToggleCollapse={() => setCollapsed((c) => !c)} unread={unread} />
        </div>
      )}

      <AnimatePresence>
        {!isDesktop && mobileOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-sm"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              className="fixed inset-y-0 left-0 z-40"
              initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}
              transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              role="dialog" aria-modal="true" aria-label="Navigation"
            >
              <Sidebar mobile onNavigate={() => setMobileOpen(false)} unread={unread} />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMobileNav={() => setMobileOpen(true)} unread={unread} onNotificationsChanged={refreshUnread} />
        <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <AnimatePresence mode="wait">
            <PageTransition key={location.pathname}>
              <Outlet />
            </PageTransition>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
