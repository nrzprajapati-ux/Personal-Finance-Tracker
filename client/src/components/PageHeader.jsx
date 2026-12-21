import { motion } from 'framer-motion';

const ease = [0.22, 1, 0.36, 1];
const rise = {
  hidden: { opacity: 0, y: 14, filter: 'blur(6px)' },
  show: { opacity: 1, y: 0, filter: 'blur(0px)', transition: { duration: 0.55, ease } },
};

export function PageHeader({ eyebrow, title, description, actions }) {
  return (
    <motion.header
      initial="hidden" animate="show"
      variants={{ show: { transition: { staggerChildren: 0.07, delayChildren: 0.05 } } }}
      className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"
    >
      <div>
        {eyebrow && (
          <motion.p variants={rise} className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-brand-600 dark:text-accent-400">
            <motion.span
              className="h-px w-6 origin-left bg-gradient-to-r from-brand-500 to-accent-400"
              initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.7, ease, delay: 0.1 }}
            />
            {eyebrow}
          </motion.p>
        )}
        <motion.h1 variants={rise} className="mt-1.5 font-display text-2xl font-bold tracking-tight text-navy sm:text-[30px] dark:text-white">{title}</motion.h1>
        {description && <motion.p variants={rise} className="mt-1.5 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{description}</motion.p>}
      </div>
      {actions && <motion.div variants={rise} className="flex shrink-0 items-center gap-2">{actions}</motion.div>}
    </motion.header>
  );
}
