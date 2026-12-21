import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { cn } from '../../utils/cn.js';

export const inputClass =
  'block w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 shadow-sm outline-none transition ' +
  'placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 disabled:bg-slate-50 disabled:text-slate-500 ' +
  'dark:border-white/10 dark:bg-white/[0.04] dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-brand-400 dark:disabled:bg-white/[0.02] ' +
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
      {(a11y) => <select className={cn(inputClass, 'pr-9')} {...a11y} {...props}>{children}</select>}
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
        className={cn('relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-50',
          checked ? 'bg-brand-600 dark:bg-brand-500' : 'bg-slate-200 dark:bg-white/10')}
      >
        <span className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </div>
  );
}

/** Segmented control for a small set of options (e.g. expense / income / transfer). */
export function Segmented({ options, value, onChange, label }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1 rounded-xl bg-slate-100 p-1 dark:bg-white/5">
      {options.map((o) => (
        <button
          key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cn('rounded-lg px-3 py-1.5 text-sm font-medium transition',
            value === o.value ? cn('bg-white shadow-sm dark:bg-ink-700', o.activeClass ?? 'text-slate-900 dark:text-white') : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white')}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
