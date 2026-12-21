import { useLocation, useOutlet } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { TrendingUp, ShieldCheck, ChartPie, Target, ArrowUpRight } from 'lucide-react';
import { ThemeToggle } from '../components/ThemeToggle.jsx';
import { AnimatedBackground } from '../components/AnimatedBackground.jsx';

const ease = [0.22, 1, 0.36, 1];

const points = [
  { icon: ChartPie, text: 'Budgets that warn you at 80% and 100%' },
  { icon: Target, text: 'Savings goals, loans and EMIs in one place' },
  { icon: ShieldCheck, text: 'Your data stays private to your account' },
];

const LINE = 'M0 150 C 40 140, 70 160, 110 120 S 170 90, 210 105 S 270 50, 310 62 S 370 20, 400 18';

function Logo({ className = '' }) {
  return (
    <span className={`relative grid size-10 place-items-center overflow-hidden rounded-xl ring-1 ring-brand-500/50 ${className}`}>
      <span aria-hidden="true" className="absolute inset-0 animate-spin-slow bg-[conic-gradient(from_0deg,transparent,rgb(184_115_79/0.8),transparent_45%)]" />
      <span aria-hidden="true" className="absolute inset-[2px] rounded-[10px] bg-navy" />
      <TrendingUp className="relative size-5 text-accent-400" aria-hidden="true" />
    </span>
  );
}

/** Decorative hero: an animated growth chart with floating glass KPI chips. */
function HeroVisual() {
  return (
    <div aria-hidden="true" className="relative mx-auto mt-10 h-64 w-full max-w-md">
      {/* Orbit rings */}
      <div className="absolute left-1/2 top-1/2 size-[22rem] -translate-x-1/2 -translate-y-1/2 animate-spin-slow rounded-full border border-dashed border-white/10" />
      <div className="absolute left-1/2 top-1/2 size-[15rem] -translate-x-1/2 -translate-y-1/2 animate-spin-slow rounded-full border border-white/[0.06] [animation-direction:reverse]">
        <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-accent-400 shadow-[0_0_14px_#e2b899]" />
      </div>

      {/* Chart card */}
      <motion.div
        initial={{ opacity: 0, y: 30, rotateX: 20 }} animate={{ opacity: 1, y: 0, rotateX: 0 }}
        transition={{ duration: 1, ease, delay: 0.2 }}
        className="absolute inset-x-6 top-6 rounded-2xl border border-white/10 bg-white/[0.06] p-4 shadow-[0_30px_60px_-20px_rgb(0_0_0/0.6)] backdrop-blur-xl"
      >
        <div className="flex items-center justify-between text-[11px] text-white/60">
          <span>Net worth</span>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-400/15 px-1.5 py-0.5 font-semibold text-emerald-300"><ArrowUpRight className="size-3" />12.4%</span>
        </div>
        <svg viewBox="0 0 400 170" className="mt-2 h-32 w-full" fill="none">
          <defs>
            <linearGradient id="hero-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#b8734f" stopOpacity="0.45" />
              <stop offset="1" stopColor="#b8734f" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hero-stroke" x1="0" x2="1">
              <stop offset="0" stopColor="#b8734f" />
              <stop offset="1" stopColor="#e2b899" />
            </linearGradient>
          </defs>
          {[40, 80, 120].map((y) => <line key={y} x1="0" x2="400" y1={y} y2={y} stroke="white" strokeOpacity="0.06" />)}
          <motion.path d={`${LINE} L400 170 L0 170 Z`} fill="url(#hero-area)"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.2, duration: 1 }} />
          <motion.path d={LINE} stroke="url(#hero-stroke)" strokeWidth="3" strokeLinecap="round"
            initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 2, ease, delay: 0.5 }} />
          <motion.circle cx="400" cy="18" r="5" fill="#e2b899"
            initial={{ scale: 0 }} animate={{ scale: [0, 1.6, 1] }} transition={{ delay: 2.4, duration: 0.6 }} />
        </svg>
      </motion.div>

      {/* Floating chips */}
      <motion.div
        initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1, duration: 0.8, ease }}
        className="absolute -left-2 bottom-0"
      >
        <div className="animate-float rounded-xl border border-white/10 bg-navy/70 px-3 py-2 text-xs shadow-xl backdrop-blur-xl">
          <p className="text-white/50">Monthly budget</p>
          <div className="mt-1.5 h-1.5 w-28 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full bg-gradient-to-r from-brand-500 to-accent-400"
              initial={{ width: 0 }} animate={{ width: '72%' }} transition={{ delay: 1.6, duration: 1.2, ease }} />
          </div>
        </div>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 1.3, duration: 0.8, ease }}
        className="absolute -right-2 bottom-8"
      >
        <div className="animate-float rounded-xl border border-white/10 bg-navy/70 px-3 py-2 text-xs shadow-xl backdrop-blur-xl [animation-delay:-3s]">
          <p className="text-white/50">Saved this month</p>
          <p className="font-display text-base font-bold text-accent-400">₹ 24,850</p>
        </div>
      </motion.div>
    </div>
  );
}

export default function AuthLayout() {
  const location = useLocation();
  const outlet = useOutlet(); // frozen per render so the exiting page keeps its own content
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.05fr_1fr]">
      <AnimatedBackground intensity="strong" />

      <aside className="relative m-3 hidden overflow-hidden rounded-[2rem] bg-navy p-12 text-white shadow-[0_40px_80px_-30px_rgb(24_32_47/0.7)] ring-1 ring-white/[0.07] lg:flex lg:flex-col">
        <div aria-hidden="true" className="absolute -right-24 -top-24 size-[30rem] animate-drift-b rounded-full bg-brand-500/30 blur-[100px]" />
        <div aria-hidden="true" className="absolute -bottom-32 -left-16 size-[28rem] animate-drift-a rounded-full bg-slate-500/30 blur-[100px]" />
        <div aria-hidden="true" className="absolute inset-0 opacity-30"
          style={{
            backgroundImage: 'linear-gradient(to right, rgb(220 225 230 / 0.06) 1px, transparent 1px), linear-gradient(to bottom, rgb(220 225 230 / 0.06) 1px, transparent 1px)',
            backgroundSize: '44px 44px',
            maskImage: 'radial-gradient(ellipse at 60% 30%, #000 20%, transparent 70%)',
            WebkitMaskImage: 'radial-gradient(ellipse at 60% 30%, #000 20%, transparent 70%)',
          }} />

        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease }} className="relative flex items-center gap-3">
          <Logo />
          <span className="font-display text-lg font-bold tracking-tight">Finance Tracker</span>
        </motion.div>

        <HeroVisual />

        <div className="relative mt-auto max-w-md">
          <motion.h2
            initial={{ opacity: 0, y: 20, filter: 'blur(8px)' }} animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{ duration: 0.8, ease, delay: 0.3 }}
            className="font-display text-4xl font-bold leading-[1.15] tracking-tight"
          >
            See where your money goes. <span className="text-gradient-copper">Decide where it should.</span>
          </motion.h2>
          <ul className="mt-8 space-y-4">
            {points.map(({ icon: Icon, text }, i) => (
              <motion.li key={text} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.12, duration: 0.5, ease }}
                className="group flex items-center gap-3 text-white/85">
                <span className="grid size-9 place-items-center rounded-lg border border-white/10 bg-white/[0.06] text-accent-400 transition-transform duration-300 group-hover:scale-110 group-hover:rotate-6">
                  <Icon className="size-[18px]" aria-hidden="true" />
                </span>
                {text}
              </motion.li>
            ))}
          </ul>
        </div>
        <p className="relative mt-12 text-xs text-white/50">Informational only. Not financial advice.</p>
      </aside>

      <main className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2 lg:invisible">
            <Logo className="size-8" />
            <span className="font-display text-sm font-bold text-navy dark:text-white">Finance Tracker</span>
          </span>
          <ThemeToggle />
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <motion.div
            initial={{ opacity: 0, y: 30, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: 'spring', stiffness: 160, damping: 22 }}
            className="glass glow-border overflow-hidden rounded-[1.75rem] p-7 sm:p-9"
          >
            <span aria-hidden="true" className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/70 to-transparent" />
            <AnimatePresence mode="wait">
              <motion.div
                key={location.pathname}
                initial={{ opacity: 0, x: 24, filter: 'blur(6px)' }}
                animate={{ opacity: 1, x: 0, filter: 'blur(0px)', transitionEnd: { filter: 'none' } }}
                exit={{ opacity: 0, x: -24, filter: 'blur(6px)' }}
                transition={{ duration: 0.35, ease }}
              >
                {outlet}
              </motion.div>
            </AnimatePresence>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
