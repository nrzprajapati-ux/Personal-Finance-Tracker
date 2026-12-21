import { useCallback, useEffect, useState } from 'react';
import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { Sidebar } from '../components/Sidebar.jsx';
import { Topbar } from '../components/Topbar.jsx';
import { PageTransition } from '../components/PageTransition.jsx';
import { AnimatedBackground } from '../components/AnimatedBackground.jsx';
import { useLocalStorage } from '../hooks/useLocalStorage.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { notificationApi } from '../services/financeService.js';

export default function AppLayout() {
  const location = useLocation();
  const outlet = useOutlet();
  const isDesktop = useMediaQuery('(min-width: 1024px)');
  const [collapsed, setCollapsed] = useLocalStorage('pft-sidebar-collapsed', false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.3 });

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
      <AnimatedBackground />
      <motion.div
        aria-hidden="true"
        className="fixed inset-x-0 top-0 z-50 h-[2px] origin-left bg-gradient-to-r from-brand-500 via-accent-400 to-brand-500"
        style={{ scaleX: progress }}
      />

      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-ivory focus:px-4 focus:py-2 focus:text-sm focus:shadow-lg dark:focus:bg-ink-800">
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
              className="fixed inset-0 z-30 bg-navy/40 backdrop-blur-md"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.div
              className="fixed inset-y-0 left-0 z-40"
              initial={{ x: -320, opacity: 0.6 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -320, opacity: 0.6 }}
              transition={{ type: 'spring', stiffness: 320, damping: 34 }}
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
              {outlet}
            </PageTransition>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
