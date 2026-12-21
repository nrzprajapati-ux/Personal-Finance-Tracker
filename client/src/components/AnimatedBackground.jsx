import { useEffect, useMemo } from 'react';
import { motion, useMotionTemplate, useMotionValue, useReducedMotion, useSpring } from 'framer-motion';
import { cn } from '../utils/cn.js';

const NOISE =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/></filter><rect width='100%' height='100%' filter='url(%23n)' opacity='0.55'/></svg>\")";

/** Deterministic pseudo-random so particles don't jump between renders. */
function seeded(i) {
  const x = Math.sin(i * 9301 + 49297) * 233280;
  return x - Math.floor(x);
}

/**
 * Fixed, decorative backdrop: drifting copper / slate aurora, a masked grid,
 * flowing "market" lines, rising particles and a cursor-following spotlight.
 * Everything runs on transform/opacity so it stays cheap to composite.
 */
export function AnimatedBackground({ className, intensity = 'normal' }) {
  const reduce = useReducedMotion();
  const mx = useMotionValue(-1000);
  const my = useMotionValue(-1000);
  const sx = useSpring(mx, { stiffness: 60, damping: 20, mass: 0.6 });
  const sy = useSpring(my, { stiffness: 60, damping: 20, mass: 0.6 });
  const spotlight = useMotionTemplate`radial-gradient(520px circle at ${sx}px ${sy}px, rgb(184 115 79 / 0.10), transparent 65%)`;

  useEffect(() => {
    if (reduce) return undefined;
    const onMove = (e) => { mx.set(e.clientX); my.set(e.clientY); };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [mx, my, reduce]);

  const particles = useMemo(() => Array.from({ length: 18 }, (_, i) => ({
    left: `${(seeded(i) * 100).toFixed(2)}%`,
    size: 2 + Math.round(seeded(i + 40) * 3),
    delay: `${(-seeded(i + 80) * 14).toFixed(2)}s`,
    duration: `${(12 + seeded(i + 120) * 14).toFixed(2)}s`,
    copper: i % 3 === 0,
  })), []);

  const strong = intensity === 'strong';

  return (
    <div aria-hidden="true" className={cn('pointer-events-none fixed inset-0 -z-10 overflow-hidden', className)}>
      {/* Base wash */}
      <div className="absolute inset-0 bg-[radial-gradient(120%_80%_at_0%_0%,#ffffff_0%,#faf7f2_45%,#eef0f2_100%)] dark:bg-[radial-gradient(120%_80%_at_0%_0%,#1f2839_0%,#121925_45%,#0c111a_100%)]" />

      {/* Aurora blobs */}
      <div className={cn('absolute -left-[10%] -top-[15%] h-[60vmax] w-[60vmax] rounded-full blur-[110px] animate-drift-a',
        strong ? 'bg-[#b8734f]/30 dark:bg-[#b8734f]/25' : 'bg-[#b8734f]/[0.16] dark:bg-[#b8734f]/[0.14]')} />
      <div className="absolute -right-[15%] top-[10%] h-[55vmax] w-[55vmax] rounded-full bg-[#68748a]/[0.18] blur-[120px] animate-drift-b dark:bg-[#68748a]/20" />
      <div className="absolute -bottom-[25%] left-[20%] h-[50vmax] w-[50vmax] rounded-full bg-[#dce1e6]/70 blur-[100px] animate-drift-c dark:bg-[#2b3547]/60" />
      <div className={cn('absolute bottom-[5%] right-[10%] h-[28vmax] w-[28vmax] rounded-full blur-[90px] animate-drift-a [animation-delay:-12s]',
        strong ? 'bg-[#e2b899]/40 dark:bg-[#e2b899]/15' : 'bg-[#e2b899]/25 dark:bg-[#e2b899]/[0.08]')} />

      {/* Masked grid */}
      <div
        className="absolute inset-0 opacity-[0.5] dark:opacity-[0.35]"
        style={{
          backgroundImage: 'linear-gradient(to right, rgb(104 116 138 / 0.09) 1px, transparent 1px), linear-gradient(to bottom, rgb(104 116 138 / 0.09) 1px, transparent 1px)',
          backgroundSize: '56px 56px',
          maskImage: 'radial-gradient(ellipse 80% 60% at 50% 30%, #000 30%, transparent 75%)',
          WebkitMaskImage: 'radial-gradient(ellipse 80% 60% at 50% 30%, #000 30%, transparent 75%)',
        }}
      />

      {/* Flowing market lines */}
      <svg className="absolute inset-x-0 bottom-0 h-[55vh] w-full" viewBox="0 0 1440 400" preserveAspectRatio="none" fill="none">
        <defs>
          <linearGradient id="bg-line-copper" x1="0" x2="1">
            <stop offset="0" stopColor="#b8734f" stopOpacity="0" />
            <stop offset="0.5" stopColor="#b8734f" stopOpacity="0.55" />
            <stop offset="1" stopColor="#e2b899" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bg-line-slate" x1="0" x2="1">
            <stop offset="0" stopColor="#68748a" stopOpacity="0" />
            <stop offset="0.5" stopColor="#68748a" stopOpacity="0.4" />
            <stop offset="1" stopColor="#68748a" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="bg-area" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#b8734f" stopOpacity="0.10" />
            <stop offset="1" stopColor="#b8734f" stopOpacity="0" />
          </linearGradient>
        </defs>
        <motion.path
          d="M0 300 C 160 260, 260 320, 400 250 S 640 150, 800 210 S 1080 120, 1240 160 S 1400 90, 1440 100 L1440 400 L0 400 Z"
          fill="url(#bg-area)"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 2 }}
        />
        <motion.path
          d="M0 300 C 160 260, 260 320, 400 250 S 640 150, 800 210 S 1080 120, 1240 160 S 1400 90, 1440 100"
          stroke="url(#bg-line-copper)" strokeWidth="1.6"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 3, ease: [0.22, 1, 0.36, 1] }}
        />
        <path
          d="M0 340 C 200 310, 300 360, 480 300 S 760 240, 920 280 S 1180 200, 1320 230 S 1420 200, 1440 205"
          stroke="url(#bg-line-slate)" strokeWidth="1.2" strokeDasharray="4 10" className="animate-dash"
        />
        <path
          d="M0 220 C 220 200, 340 240, 520 190 S 820 110, 980 150 S 1250 80, 1440 60"
          stroke="url(#bg-line-copper)" strokeWidth="1" strokeDasharray="2 14" className="animate-dash [animation-direction:reverse] opacity-60"
        />
      </svg>

      {/* Rising particles */}
      <div className="absolute inset-x-0 bottom-0 h-full">
        {particles.map((p, i) => (
          <span
            key={i}
            className={cn('absolute bottom-[-10px] rounded-full animate-rise', p.copper ? 'bg-[#b8734f]/50' : 'bg-[#68748a]/35 dark:bg-[#dce1e6]/25')}
            style={{ left: p.left, width: p.size, height: p.size, animationDelay: p.delay, animationDuration: p.duration }}
          />
        ))}
      </div>

      {/* Cursor spotlight */}
      {!reduce && <motion.div className="absolute inset-0" style={{ background: spotlight }} />}

      {/* Film grain */}
      <div className="absolute inset-0 opacity-[0.035] mix-blend-multiply dark:opacity-[0.05] dark:mix-blend-screen" style={{ backgroundImage: NOISE }} />
    </div>
  );
}
