import { Children, isValidElement, useCallback, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { useFloating, useOutsideClose } from './floating.js';

/** Plain text of an <option>'s children (handles `{a} ({b})` style arrays). */
function textOf(node) {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement(node)) return textOf(node.props.children);
  return '';
}

/** Reads <option> elements (also inside fragments / arrays) into a flat list. */
function readOptions(children) {
  const out = [];
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    if (child.type === 'option') {
      const label = textOf(child.props.children);
      out.push({ value: String(child.props.value ?? label), label, disabled: !!child.props.disabled });
    } else if (child.props?.children) {
      out.push(...readOptions(child.props.children));
    }
  });
  return out;
}

/**
 * Drop-in replacement for a native <select>: same `value`, `onChange(e)` (with
 * e.target.value) and <option> children, rendered as a palette-styled glass listbox.
 * Focus stays on the trigger button; the list is driven with aria-activedescendant.
 */
export function SelectMenu({
  value, onChange, children, className, disabled, name, id, placeholder = 'Select…',
  'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy,
}) {
  const options = useMemo(() => readOptions(children), [children]);
  const current = String(value ?? '');
  const selectedIndex = options.findIndex((o) => o.value === current);
  const selected = options[selectedIndex];

  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const typeahead = useRef({ text: '', t: 0 });
  const uid = useId();
  const pos = useFloating(buttonRef, open, { height: 300 });

  const close = useCallback(() => setOpen(false), []);
  useOutsideClose(open, close, buttonRef, listRef);

  const openList = () => {
    if (disabled) return;
    setActive(selectedIndex >= 0 ? selectedIndex : options.findIndex((o) => !o.disabled));
    setOpen(true);
  };

  const commit = (opt) => {
    if (!opt || opt.disabled) return;
    setOpen(false);
    buttonRef.current?.focus();
    if (opt.value !== current) onChange?.({ target: { value: opt.value, name }, currentTarget: { value: opt.value, name } });
  };

  const step = (from, dir) => {
    let i = from;
    for (let n = 0; n < options.length; n += 1) {
      i = (i + dir + options.length) % options.length;
      if (!options[i].disabled) return i;
    }
    return from;
  };

  const scrollTo = (i) => {
    requestAnimationFrame(() => listRef.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }));
  };

  const onKeyDown = (e) => {
    if (disabled) return;
    if (!open) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); openList(); }
      return;
    }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    let next = active;
    if (e.key === 'ArrowDown') next = step(active, 1);
    else if (e.key === 'ArrowUp') next = step(active < 0 ? 0 : active, -1);
    else if (e.key === 'Home') next = step(-1, 1);
    else if (e.key === 'End') next = step(options.length, -1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); commit(options[active]); return; }
    else if (e.key.length === 1) {
      const now = Date.now();
      const ta = typeahead.current;
      ta.text = now - ta.t > 600 ? e.key.toLowerCase() : ta.text + e.key.toLowerCase();
      ta.t = now;
      const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(ta.text));
      if (hit >= 0) next = hit;
    } else return;
    e.preventDefault();
    setActive(next);
    scrollTo(next);
  };

  const listId = `${uid}-list`;

  return (
    <>
      <button
        ref={buttonRef}
        id={id}
        type="button"
        disabled={disabled}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${uid}-o${active}` : undefined}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          'group/sel flex w-full items-center justify-between gap-2 rounded-xl border border-slate-200/90 bg-white/70 px-3.5 py-2.5 text-left text-sm text-navy',
          'shadow-[inset_0_1px_2px_rgb(24_32_47/0.04)] outline-none backdrop-blur-sm transition duration-300',
          'hover:border-slate-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-500/15',
          'disabled:cursor-not-allowed disabled:bg-slate-100/60 disabled:text-slate-500',
          'dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:focus-visible:border-brand-400 dark:disabled:bg-white/[0.02]',
          'aria-[invalid=true]:border-rose-400',
          open && 'border-brand-500 ring-4 ring-brand-500/15 dark:border-brand-400',
          className,
        )}
      >
        <span className={cn('truncate', !selected && 'text-slate-400')}>{selected?.label || placeholder}</span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 25 }}
          className={cn('shrink-0 text-slate-400 transition-colors group-hover/sel:text-brand-500', open && 'text-brand-500')}>
          <ChevronDown className="size-4" aria-hidden="true" />
        </motion.span>
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={ariaLabel}
              initial={{ opacity: 0, y: pos.up ? 8 : -8, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.up ? 6 : -6, scale: 0.98, pointerEvents: 'none' }}
              transition={{ type: 'spring', stiffness: 480, damping: 34 }}
              style={{ position: 'fixed', left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
              className={cn('glass-strong z-[70] overflow-y-auto overscroll-contain rounded-2xl p-1.5', pos.up ? 'origin-bottom' : 'origin-top')}
              onMouseDown={(e) => e.preventDefault()} // keep focus on the trigger
            >
              {options.length === 0 && <li className="px-3 py-2 text-sm text-slate-500">No options</li>}
              {options.map((o, i) => {
                const isSel = o.value === current;
                const isActive = i === active;
                return (
                  <motion.li
                    key={`${o.value}-${i}`}
                    id={`${uid}-o${i}`}
                    data-i={i}
                    role="option"
                    aria-selected={isSel}
                    aria-disabled={o.disabled || undefined}
                    initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: Math.min(i, 10) * 0.018, duration: 0.2 }}
                    onMouseEnter={() => !o.disabled && setActive(i)}
                    onClick={() => commit(o)}
                    className={cn(
                      'relative flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm transition-colors',
                      o.disabled ? 'cursor-not-allowed text-slate-400/80 dark:text-slate-500'
                        : isSel ? 'font-semibold text-brand-700 dark:text-accent-400' : 'text-slate-700 dark:text-slate-200',
                    )}
                  >
                    {isActive && !o.disabled && (
                      <motion.span layoutId={`${uid}-hl`} transition={{ type: 'spring', stiffness: 600, damping: 40 }}
                        className="absolute inset-0 rounded-lg bg-gradient-to-r from-brand-500/15 to-brand-500/5 ring-1 ring-brand-500/20 dark:from-brand-400/20 dark:to-brand-400/5" />
                    )}
                    <span className="relative truncate">{o.label || '\u00a0'}</span>
                    {isSel && <Check className="relative size-4 shrink-0 text-brand-500" aria-hidden="true" />}
                  </motion.li>
                );
              })}
            </motion.ul>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
