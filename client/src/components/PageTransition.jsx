import { motion } from 'framer-motion';

const ease = [0.22, 1, 0.36, 1];

export function PageTransition({ children }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.985, filter: 'blur(8px)' }}
      // transitionEnd clears filter/transform so the settled page never traps fixed-position children
      animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)', transitionEnd: { filter: 'none', transform: 'none' } }}
      exit={{ opacity: 0, y: -10, scale: 0.99, filter: 'blur(6px)' }}
      transition={{ duration: 0.45, ease }}
    >
      {children}
    </motion.div>
  );
}
