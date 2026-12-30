import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Check, UserPlus } from 'lucide-react';
import { Input, PasswordInput } from '../../components/ui/Form.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth, useToast } from '../../hooks/useAuth.js';
import { cn } from '../../utils/cn.js';

export const passwordRules = [
  { test: (p) => p.length >= 8 && p.length <= 72, label: '8–72 characters' },
  { test: (p) => /[a-z]/.test(p), label: 'A lowercase letter' },
  { test: (p) => /[A-Z]/.test(p), label: 'An uppercase letter' },
  { test: (p) => /\d/.test(p), label: 'A number' },
];

export function PasswordChecklist({ password }) {
  return (
    <ul className="mt-2 grid grid-cols-2 gap-1.5" aria-label="Password requirements">
      {passwordRules.map((r) => {
        const ok = r.test(password);
        return (
          <li key={r.label} className={cn('flex items-center gap-1.5 text-xs', ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400')}>
            <Check className={cn('size-3.5', !ok && 'opacity-40')} aria-hidden="true" />{r.label}
            <span className="sr-only">{ok ? '(met)' : '(not met)'}</span>
          </li>
        );
      })}
    </ul>
  );
}

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (form.name.trim().length < 2) errs.name = 'Enter your name (at least 2 characters)';
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Enter a valid email address';
    if (!passwordRules.every((r) => r.test(form.password))) errs.password = 'Password does not meet the requirements';
    if (form.confirm !== form.password) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      const { welcomeEmail } = await register({ name: form.name.trim(), email: form.email.trim(), password: form.password });
      toast.success(welcomeEmail === 'sent'
        ? `Account created. A welcome email is on its way to ${form.email.trim()}.`
        : 'Account created. Start by adding an account.');
      if (welcomeEmail === 'failed') toast.error('Your account is ready, but we could not send the welcome email.');
      navigate('/accounts', { replace: true });
    } catch (err) {
      setErrors(err.details ?? { email: err.message });
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Create your account</h1>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Track spending, set budgets and reach your goals.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Input label="Full name" autoComplete="name" value={form.name} onChange={set('name')} error={errors.name} autoFocus />
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} />
        <div>
          <PasswordInput autoComplete="new-password" value={form.password} onChange={set('password')} error={errors.password} />
          <PasswordChecklist password={form.password} />
        </div>
        <PasswordInput label="Confirm password" autoComplete="new-password" value={form.confirm} onChange={set('confirm')} error={errors.confirm} />
        <Button type="submit" loading={busy} icon={UserPlus} className="w-full justify-center">Create account</Button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        Already have an account? <Link to="/login" className="font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">Sign in</Link>
      </p>
    </motion.div>
  );
}
