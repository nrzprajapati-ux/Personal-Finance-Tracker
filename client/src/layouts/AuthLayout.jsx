import { Outlet } from 'react-router-dom';
import { motion } from 'framer-motion';
import { TrendingUp, ShieldCheck, ChartPie, Target } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle.jsx';

const points = [
  { icon: ChartPie, text: 'Budgets that warn you at 80% and 100%' },
  { icon: Target, text: 'Savings goals, loans and EMIs in one place' },
  { icon: ShieldCheck, text: 'Your data stays private to your account' },
];

export default function AuthLayout() {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-700 via-brand-600 to-accent-600 p-12 text-white lg:flex lg:flex-col">
        <div aria-hidden="true" className="absolute -right-24 -top-24 size-96 rounded-full bg-white/10 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 -left-16 size-[28rem] rounded-full bg-accent-400/20 blur-3xl" />
        <div className="relative flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-white/15 ring-1 ring-white/25"><TrendingUp className="size-5" aria-hidden="true" /></span>
          <span className="text-lg font-semibold tracking-tight">Finance Tracker</span>
        </div>
        <div className="relative mt-auto max-w-md">
          <h2 className="text-4xl font-semibold leading-tight tracking-tight">See where your money goes. Decide where it should.</h2>
          <ul className="mt-8 space-y-4">
            {points.map(({ icon: Icon, text }, i) => (
              <motion.li key={text} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.08 }}
                className="flex items-center gap-3 text-white/90">
                <span className="grid size-9 place-items-center rounded-lg bg-white/10"><Icon className="size-[18px]" aria-hidden="true" /></span>
                {text}
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-white/60">Informational only. Not financial advice.</p>
      </aside>

      <main className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 lg:invisible">
            <span className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-brand-600 to-accent-500 text-white"><TrendingUp className="size-4" aria-hidden="true" /></span>
            <span className="text-sm font-semibold text-slate-900 dark:text-white">Finance Tracker</span>
          </span>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
