import {
  Activity, LayoutDashboard, ArrowLeftRight, Wallet, ChartPie, Target, Landmark,
  Repeat, Sparkles, FileText, Bell, Shield, Settings,
} from 'lucide-react';

/**
 * Sidebar navigation. `roles` controls who sees each item: regular users get
 * the finance modules; administrators get the admin tools (they have no
 * access to anyone's financial records).
 */
export const navSections = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['user'] },
      { to: '/admin', label: 'Admin panel', icon: Shield, roles: ['admin'] },
    ],
  },
  {
    label: 'Money',
    roles: ['user'],
    items: [
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight, roles: ['user'] },
      { to: '/accounts', label: 'Accounts', icon: Wallet, roles: ['user'] },
      { to: '/budgets', label: 'Budgets', icon: ChartPie, roles: ['user'] },
      { to: '/goals', label: 'Savings goals', icon: Target, roles: ['user'] },
      { to: '/loans', label: 'Loans & EMI', icon: Landmark, roles: ['user'] },
      { to: '/subscriptions', label: 'Recurring', icon: Repeat, roles: ['user'] },
    ],
  },
  {
    label: 'Analyse',
    roles: ['user'],
    items: [
      { to: '/insights', label: 'Insights', icon: Sparkles, roles: ['user'] },
      { to: '/reports', label: 'Reports', icon: FileText, roles: ['user'] },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell, roles: ['user', 'admin'], badge: 'unread' },
      { to: '/settings', label: 'Settings', icon: Settings, roles: ['user', 'admin'] },
      { to: '/status', label: 'System status', icon: Activity, roles: ['admin'] },
    ],
  },
];

export function sectionsFor(role) {
  return navSections
    .map((s) => ({ ...s, items: s.items.filter((i) => i.roles.includes(role)) }))
    .filter((s) => s.items.length);
}

export const allNavItems = navSections.flatMap((s) => s.items);
export const homeFor = (role) => (role === 'admin' ? '/admin' : '/dashboard');
