import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { cn } from '../../utils/cn.js';
import { formatDate } from '../../utils/format.js';
import { useFloating, useOutsideClose } from './floating.js';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
const MONTHS = Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(2000, m, 1)));

const pad = (n) => String(n).padStart(2, '0');
const toISO = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parseISO = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  return m ? { y: Number(m[1]), m: Number(m[2]) - 1, d: Number(m[3]) } : null;
};
const todayParts = () => { const t = new Date(); return { y: t.getFullYear(), m: t.getMonth(), d: t.getDate() }; };
const daysIn = (y, m) => new Date(y, m + 1, 0).getDate();
const addDaysISO = (iso, n) => { const p = parseISO(iso); const dt = new Date(p.y, p.m, p.d + n); return toISO(dt.getFullYear(), dt.getMonth(), dt.getDate()); };
const addMonthsISO = (iso, n) => {
  const p = parseISO(iso);
  const first = new Date(p.y, p.m + n, 1);
  return toISO(first.getFullYear(), first.getMonth(), Math.min(p.d, daysIn(first.getFullYear(), first.getMonth())));
};

/**
 * Drop-in replacement for <input type="date">: emits onChange({ target: { value: 'YYYY-MM-DD' } }),
 * honours min / max, and opens a palette-styled glass calendar with day, month and year views.
 */
export function DatePicker({
  value: rawValue, onChange, min, max, disabled, name, id, clearable = false, placeholder = 'Select date', className,
  'aria-label': ariaLabel, 'aria-invalid': ariaInvalid, 'aria-describedby': ariaDescribedBy,
}) {
  // Accept 'YYYY-MM-DD' or a timestamp string; anything else is treated as empty
  const value = typeof rawValue === 'string' && parseISO(rawValue.slice(0, 10)) ? rawValue.slice(0, 10) : '';
  const [open, setOpen] = useState(false);
  const [view, setView] = useState('days'); // 'days' | 'months' | 'years'
  const [cursor, setCursor] = useState(() => value || toISO(todayParts().y, todayParts().m, todayParts().d)); // focused day
  const [dir, setDir] = useState(0);
  const buttonRef = useRef(null);
  const panelRef = useRef(null);
  const uid = useId();
  const pos = useFloating(buttonRef, open, { height: 380, minWidth: 300 });

  const close = useCallback(() => { setOpen(false); }, []);
  useOutsideClose(open, close, buttonRef, panelRef);

  const inRange = useCallback((iso) => (!min || iso >= min) && (!max || iso <= max), [min, max]);
  const clamp = (iso) => (min && iso < min ? min : max && iso > max ? max : iso);

  const openPanel = () => {
    if (disabled) return;
    const t = todayParts();
    setCursor(clamp(value || toISO(t.y, t.m, t.d)));
    setView('days');
    setDir(0);
    setOpen(true);
  };

  // Move focus into the grid when it opens / the cursor changes
  useEffect(() => {
    if (!open || view !== 'days') return;
    const t = requestAnimationFrame(() => panelRef.current?.querySelector(`[data-iso="${cursor}"]`)?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(t);
  }, [open, view, cursor]);

  const emit = (iso) => onChange?.({ target: { value: iso, name }, currentTarget: { value: iso, name } });
  const pick = (iso) => {
    if (!inRange(iso)) return;
    emit(iso);
    setOpen(false);
    buttonRef.current?.focus();
  };

  const c = parseISO(cursor);
  const shiftMonth = (n) => { setDir(n); setCursor((cur) => addMonthsISO(cur, n)); };

  const grid = useMemo(() => {
    const first = new Date(c.y, c.m, 1).getDay();
    const total = daysIn(c.y, c.m);
    const prevTotal = daysIn(c.y, c.m - 1 < 0 ? 11 : c.m - 1);
    return Array.from({ length: 42 }, (_, i) => {
      const day = i - first + 1;
      if (day < 1) { const dt = new Date(c.y, c.m - 1, prevTotal + day); return { iso: toISO(dt.getFullYear(), dt.getMonth(), dt.getDate()), d: dt.getDate(), out: true }; }
      if (day > total) { const dt = new Date(c.y, c.m + 1, day - total); return { iso: toISO(dt.getFullYear(), dt.getMonth(), dt.getDate()), d: dt.getDate(), out: true }; }
      return { iso: toISO(c.y, c.m, day), d: day, out: false };
    });
  }, [c.y, c.m]);

  const t = todayParts();
  const todayISO = toISO(t.y, t.m, t.d);

  const onGridKey = (e) => {
    const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let next = null;
    if (moves[e.key] !== undefined) next = addDaysISO(cursor, moves[e.key]);
    else if (e.key === 'PageUp') next = addMonthsISO(cursor, e.shiftKey ? -12 : -1);
    else if (e.key === 'PageDown') next = addMonthsISO(cursor, e.shiftKey ? 12 : 1);
    else if (e.key === 'Home') next = addDaysISO(cursor, -new Date(c.y, c.m, c.d).getDay());
    else if (e.key === 'End') next = addDaysISO(cursor, 6 - new Date(c.y, c.m, c.d).getDay());
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(cursor); return; }
    if (next) {
      e.preventDefault();
      const n = parseISO(next);
      if (n.m !== c.m || n.y !== c.y) setDir(next > cursor ? 1 : -1);
      setCursor(next);
    }
  };

  const onPanelKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setOpen(false); buttonRef.current?.focus(); }
  };

  const yearStart = c.y - (c.y % 12);
  const label = value ? formatDate(value, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) : '';

  return (
    <>
      <div className={cn('relative', className)}>
        <button
          ref={buttonRef}
          id={id}
          type="button"
          disabled={disabled}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={ariaLabel ? `${ariaLabel}${label ? `, ${label}` : ''}` : undefined}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
          onClick={() => (open ? setOpen(false) : openPanel())}
          onKeyDown={(e) => { if (!open && (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openPanel(); } }}
          className={cn(
            'group/date flex w-full items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white/70 px-3.5 py-2.5 text-left text-sm text-navy tabular-nums',
            'shadow-[inset_0_1px_2px_rgb(24_32_47/0.04)] outline-none backdrop-blur-sm transition duration-300',
            'hover:border-slate-300 focus-visible:border-brand-500 focus-visible:ring-4 focus-visible:ring-brand-500/15',
            'disabled:cursor-not-allowed disabled:bg-slate-100/60 disabled:text-slate-500',
            'dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:focus-visible:border-brand-400 dark:disabled:bg-white/[0.02]',
            'aria-[invalid=true]:border-rose-400',
            open && 'border-brand-500 ring-4 ring-brand-500/15 dark:border-brand-400',
            clearable && value && 'pr-10',
          )}
        >
          <CalendarDays className={cn('size-4 shrink-0 text-slate-400 transition-all duration-300 group-hover/date:scale-110 group-hover/date:text-brand-500', open && 'text-brand-500')} aria-hidden="true" />
          <span className={cn('flex-1 truncate', !value && 'text-slate-400')}>{label || placeholder}</span>
        </button>
        {clearable && value && !disabled && (
          <button type="button" onClick={() => emit('')} aria-label="Clear date"
            className="absolute inset-y-0 right-0 grid w-10 place-items-center text-slate-400 transition hover:text-brand-600">
            <X className="size-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={panelRef}
              role="dialog"
              aria-modal="false"
              aria-label={ariaLabel ? `Choose ${ariaLabel.toLowerCase()}` : 'Choose date'}
              onKeyDown={onPanelKey}
              initial={{ opacity: 0, y: pos.up ? 10 : -10, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: pos.up ? 8 : -8, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 440, damping: 32 }}
              style={{ position: 'fixed', left: pos.left, width: 300, top: pos.top, bottom: pos.bottom }}
              className={cn('glass-strong z-[70] overflow-hidden rounded-2xl p-3', pos.up ? 'origin-bottom' : 'origin-top')}
            >
              <span aria-hidden="true" className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-brand-500/70 to-transparent" />

              {/* Header */}
              <div className="flex items-center justify-between gap-2 pb-2">
                <button type="button" id={`${uid}-h`}
                  onClick={() => setView((v) => (v === 'days' ? 'months' : v === 'months' ? 'years' : 'days'))}
                  className="rounded-lg px-2 py-1 font-display text-sm font-bold text-navy transition hover:bg-brand-500/10 hover:text-brand-700 dark:text-white dark:hover:text-accent-400"
                  aria-live="polite">
                  {view === 'days' && `${MONTHS[c.m]} ${c.y}`}
                  {view === 'months' && c.y}
                  {view === 'years' && `${yearStart} – ${yearStart + 11}`}
                </button>
                <div className="flex gap-1">
                  {[[-1, ChevronLeft, 'Previous'], [1, ChevronRight, 'Next']].map(([n, Icon, l]) => (
                    <motion.button key={n} type="button" whileTap={{ scale: 0.85 }}
                      aria-label={`${l} ${view === 'days' ? 'month' : view === 'months' ? 'year' : 'years'}`}
                      onClick={() => (view === 'days' ? shiftMonth(n) : setCursor((cur) => addMonthsISO(cur, n * (view === 'months' ? 12 : 144))))}
                      className="grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-brand-500/10 hover:text-brand-600 dark:text-slate-400 dark:hover:text-accent-400">
                      <Icon className="size-4" aria-hidden="true" />
                    </motion.button>
                  ))}
                </div>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {view === 'days' && (
                  <motion.div key={`d-${c.y}-${c.m}`}
                    initial={{ opacity: 0, x: dir * 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: dir * -24 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}>
                    <div className="grid grid-cols-7 pb-1 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-400" aria-hidden="true">
                      {WEEKDAYS.map((w) => <span key={w} className="py-1">{w}</span>)}
                    </div>
                    <div role="grid" aria-labelledby={`${uid}-h`} onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
                      {grid.map(({ iso, d, out }) => {
                        const sel = iso === value;
                        const isToday = iso === todayISO;
                        const ok = inRange(iso);
                        return (
                          <button
                            key={iso}
                            type="button"
                            role="gridcell"
                            data-iso={iso}
                            tabIndex={iso === cursor ? 0 : -1}
                            aria-selected={sel}
                            aria-current={isToday ? 'date' : undefined}
                            aria-label={formatDate(iso, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
                            disabled={!ok}
                            onClick={() => pick(iso)}
                            onFocus={() => iso !== cursor && setCursor(iso)}
                            className={cn(
                              'relative grid aspect-square place-items-center rounded-lg text-sm tabular-nums outline-none transition-colors',
                              out ? 'text-slate-400/70 dark:text-slate-500/70' : 'text-slate-700 dark:text-slate-200',
                              ok && !sel && 'hover:bg-brand-500/10 hover:text-brand-700 dark:hover:text-accent-400',
                              !ok && 'cursor-not-allowed opacity-30 line-through',
                              iso === cursor && !sel && 'ring-2 ring-brand-500/40',
                              isToday && !sel && 'font-bold text-brand-600 dark:text-accent-400',
                              sel && 'font-semibold text-white',
                            )}
                          >
                            {sel && (
                              <motion.span layoutId={`${uid}-sel`} transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                                className="absolute inset-0 rounded-lg bg-gradient-to-b from-brand-500 to-brand-600 shadow-[0_6px_14px_-4px_rgb(184_115_79/0.7)]" />
                            )}
                            <span className="relative">{d}</span>
                            {isToday && !sel && <span className="absolute bottom-1 size-1 rounded-full bg-brand-500" />}
                          </button>
                        );
                      })}
                    </div>
                  </motion.div>
                )}

                {view === 'months' && (
                  <motion.div key="m" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.18 }} className="grid grid-cols-3 gap-1.5 py-1">
                    {MONTHS.map((mName, m) => (
                      <button key={mName} type="button"
                        onClick={() => { setCursor(toISO(c.y, m, Math.min(c.d, daysIn(c.y, m)))); setView('days'); setDir(0); }}
                        className={cn('rounded-xl py-3 text-sm font-medium transition',
                          m === c.m ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[var(--shadow-glow)]' : 'text-slate-700 hover:bg-brand-500/10 hover:text-brand-700 dark:text-slate-200 dark:hover:text-accent-400')}>
                        {mName}
                      </button>
                    ))}
                  </motion.div>
                )}

                {view === 'years' && (
                  <motion.div key="y" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.18 }} className="grid grid-cols-3 gap-1.5 py-1">
                    {Array.from({ length: 12 }, (_, i) => yearStart + i).map((y) => (
                      <button key={y} type="button"
                        onClick={() => { setCursor(toISO(y, c.m, Math.min(c.d, daysIn(y, c.m)))); setView('months'); }}
                        className={cn('rounded-xl py-3 text-sm font-medium tabular-nums transition',
                          y === c.y ? 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[var(--shadow-glow)]' : 'text-slate-700 hover:bg-brand-500/10 hover:text-brand-700 dark:text-slate-200 dark:hover:text-accent-400',
                          y === t.y && y !== c.y && 'ring-1 ring-brand-500/40')}>
                        {y}
                      </button>
                    ))}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Footer */}
              <div className="mt-2 flex items-center justify-between border-t border-slate-200/70 pt-2 dark:border-white/[0.06]">
                <button type="button" disabled={!inRange(todayISO)} onClick={() => pick(todayISO)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-brand-600 transition hover:bg-brand-500/10 disabled:opacity-40 dark:text-accent-400">
                  Today
                </button>
                {clearable && value && (
                  <button type="button" onClick={() => { emit(''); setOpen(false); buttonRef.current?.focus(); }}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-200/60 hover:text-navy dark:hover:bg-white/5 dark:hover:text-white">
                    Clear
                  </button>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
