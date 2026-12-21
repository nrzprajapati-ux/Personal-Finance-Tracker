import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { motion } from 'framer-motion';
import { cn } from '../../utils/cn.js';
import { SelectMenu } from './SelectMenu.jsx';
import { DatePicker } from './DatePicker.jsx';

export const inputClass =
  'block w-full rounded-xl border border-slate-200/90 bg-white/70 px-3.5 py-2.5 text-sm text-navy shadow-[inset_0_1px_2px_rgb(24_32_47/0.04)] outline-none backdrop-blur-sm transition duration-300 ' +
  'placeholder:text-slate-400 hover:border-slate-300 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-100/60 disabled:text-slate-500 ' +
  'dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400 dark:focus:bg-white/[0.07] dark:disabled:bg-white/[0.02] ' +
  'aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:ring-rose-500/10';

/** Label + control + hint/error, wired up with ids for screen readers. */
export function Field({ label, error, hint, children, className, optional }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="mb-1.5 flex items-center gap-1 text-sm font-medium text-slate-700 dark:text-slate-200">
          {label}{optional && <span className="text-xs font-normal text-slate-400">(optional)</span>}
        </label>
      )}
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error ? (
        <p id={`${id}-error`} className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{error}</p>
      ) : hint ? (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{hint}</p>
      ) : null}
    </div>
  );
}

export function Input({ label, error, hint, className, optional, ...props }) {
  if (props.type === 'date') {
    const { type: _type, ...rest } = props;
    return (
      <Field label={label} error={error} hint={hint} className={className} optional={optional}>
        {(a11y) => <DatePicker aria-label={typeof label === 'string' ? label : undefined} clearable={!!optional} {...a11y} {...rest} />}
      </Field>
    );
  }
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optional}>
      {(a11y) => <input className={inputClass} {...a11y} {...props} />}
    </Field>
  );
}

export function MoneyInput({ label, error, hint, className, currencySymbol = '₹', optional, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optional}>
      {(a11y) => (
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-sm text-slate-400">{currencySymbol}</span>
          <input type="text" inputMode="decimal" autoComplete="off" placeholder="0.00" className={cn(inputClass, 'pl-8 tabular-nums')} {...a11y} {...props} />
        </div>
      )}
    </Field>
  );
}

export function PasswordInput({ label = 'Password', error, hint, className, ...props }) {
  const [show, setShow] = useState(false);
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a11y) => (
        <div className="relative">
          <input type={show ? 'text' : 'password'} className={cn(inputClass, 'pr-11')} {...a11y} {...props} />
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
            {show ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
          </button>
        </div>
      )}
    </Field>
  );
}

export function Select({ label, error, hint, className, children, optional, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optional}>
      {(a11y) => <SelectMenu aria-label={typeof label === 'string' ? label : undefined} {...a11y} {...props}>{children}</SelectMenu>}
    </Field>
  );
}

export function Textarea({ label, error, hint, className, optional, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className} optional={optional}>
      {(a11y) => <textarea rows={3} className={cn(inputClass, 'resize-y')} {...a11y} {...props} />}
    </Field>
  );
}

export function Toggle({ label, description, checked, onChange, disabled }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <label htmlFor={id} className="text-sm font-medium text-slate-700 dark:text-slate-200">{label}</label>
        {description && <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      <button
        id={id} type="button" role="switch" aria-checked={checked} disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn('relative inline-flex h-6 w-11 shrink-0 rounded-full p-0.5 transition-colors duration-300 disabled:opacity-50',
          checked ? 'justify-end bg-gradient-to-r from-brand-500 to-brand-600 shadow-[0_0_14px_-2px_rgb(184_115_79/0.6)]' : 'justify-start bg-slate-200 dark:bg-white/10')}
      >
        <motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} className="size-5 rounded-full bg-white shadow" />
      </button>
    </div>
  );
}

/** Segmented control for a small set of options (e.g. expense / income / transfer). */
export function Segmented({ options, value, onChange, label }) {
  const uid = useId();
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-200/50 p-1 dark:bg-white/5">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('relative rounded-lg px-3 py-1.5 text-sm font-medium transition-colors',
            value === o.value ? (o.activeClass ?? 'text-navy dark:text-white') : 'text-slate-500 hover:text-navy dark:text-slate-400 dark:hover:text-white')}
        >
          {value === o.value && (
            <motion.span layoutId={`seg-${uid}`} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              className="absolute inset-0 rounded-lg bg-white shadow-sm dark:bg-ink-700" />
          )}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  );
}
