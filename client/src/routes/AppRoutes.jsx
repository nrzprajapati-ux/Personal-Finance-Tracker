import { lazy, Suspense } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AppLayout from '../layouts/AppLayout.jsx';
import AuthLayout from '../layouts/AuthLayout.jsx';
import NotFoundPage from '../pages/NotFoundPage.jsx';
import { PageLoader } from '../components/ui/Feedback.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { homeFor } from './navigation.js';

// Pages are code-split so the first load stays small.
const LoginPage = lazy(() => import('../pages/auth/LoginPage.jsx'));
const RegisterPage = lazy(() => import('../pages/auth/RegisterPage.jsx'));
const ForgotPasswordPage = lazy(() => import('../pages/auth/ForgotPasswordPage.jsx'));
const ResetPasswordPage = lazy(() => import('../pages/auth/ResetPasswordPage.jsx'));
const DashboardPage = lazy(() => import('../pages/DashboardPage.jsx'));
const TransactionsPage = lazy(() => import('../pages/TransactionsPage.jsx'));
const AccountsPage = lazy(() => import('../pages/AccountsPage.jsx'));
const BudgetsPage = lazy(() => import('../pages/BudgetsPage.jsx'));
const GoalsPage = lazy(() => import('../pages/GoalsPage.jsx'));
const LoansPage = lazy(() => import('../pages/LoansPage.jsx'));
const RecurringPage = lazy(() => import('../pages/RecurringPage.jsx'));
const InsightsPage = lazy(() => import('../pages/InsightsPage.jsx'));
const ReportsPage = lazy(() => import('../pages/ReportsPage.jsx'));
const NotificationsPage = lazy(() => import('../pages/NotificationsPage.jsx'));
const SettingsPage = lazy(() => import('../pages/SettingsPage.jsx'));
const AdminPage = lazy(() => import('../pages/AdminPage.jsx'));
const SystemStatusPage = lazy(() => import('../pages/SystemStatusPage.jsx'));

function FullScreenLoader() {
  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
      <span className="size-10 animate-spin rounded-full border-4 border-brand-500/20 border-t-brand-500" />
    </div>
  );
}

/** Requires a session (and optionally a role); remembers where the user was going. */
function RequireAuth({ roles, children }) {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <FullScreenLoader />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (roles && !roles.includes(user.role)) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

function PublicOnly({ children }) {
  const { user, status } = useAuth();
  if (status === 'loading') return <FullScreenLoader />;
  if (user) return <Navigate to={homeFor(user.role)} replace />;
  return children;
}

function Home() {
  const { user } = useAuth();
  return <Navigate to={homeFor(user.role)} replace />;
}

const page = (el) => <Suspense fallback={<PageLoader />}>{el}</Suspense>;
const userOnly = (el) => <RequireAuth roles={['user']}>{page(el)}</RequireAuth>;
const adminOnly = (el) => <RequireAuth roles={['admin']}>{page(el)}</RequireAuth>;

export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicOnly><AuthLayout /></PublicOnly>}>
        <Route path="login" element={page(<LoginPage />)} />
        <Route path="register" element={page(<RegisterPage />)} />
        <Route path="forgot-password" element={page(<ForgotPasswordPage />)} />
      </Route>
      {/* Reset works whether or not someone is signed in on this browser. */}
      <Route element={<AuthLayout />}>
        <Route path="reset-password" element={page(<ResetPasswordPage />)} />
      </Route>

      <Route element={<RequireAuth><AppLayout /></RequireAuth>}>
        <Route index element={<Home />} />
        <Route path="dashboard" element={userOnly(<DashboardPage />)} />
        <Route path="transactions" element={userOnly(<TransactionsPage />)} />
        <Route path="accounts" element={userOnly(<AccountsPage />)} />
        <Route path="budgets" element={userOnly(<BudgetsPage />)} />
        <Route path="goals" element={userOnly(<GoalsPage />)} />
        <Route path="loans" element={userOnly(<LoansPage />)} />
        <Route path="subscriptions" element={userOnly(<RecurringPage />)} />
        <Route path="insights" element={userOnly(<InsightsPage />)} />
        <Route path="reports" element={userOnly(<ReportsPage />)} />
        <Route path="notifications" element={page(<NotificationsPage />)} />
        <Route path="settings" element={page(<SettingsPage />)} />
        <Route path="admin" element={adminOnly(<AdminPage />)} />
        <Route path="status" element={adminOnly(<SystemStatusPage />)} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
