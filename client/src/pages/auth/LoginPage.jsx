import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogIn } from 'lucide-react';
import { Input, PasswordInput } from '../../components/ui/Form.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { homeFor } from '../../routes/navigation.js';

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!/^\S+@\S+\.\S+$/.test(form.email)) errs.email = 'Enter a valid email address';
    if (!form.password) errs.password = 'Password is required';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setError('');
    try {
      const user = await login(form.email.trim(), form.password);
      const from = location.state?.from;
      navigate(from && from !== '/' ? from : homeFor(user.role), { replace: true });
    } catch (err) {
      setError(err.message);
      setErrors(err.details ?? {});
    } finally {
      setBusy(false);
    }
  };

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Welcome back</h1>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Sign in to your account to continue.</p>

      {error && <p role="alert" className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">{error}</p>}

      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set('email')} error={errors.email} autoFocus />
        <div>
          <PasswordInput autoComplete="current-password" value={form.password} onChange={set('password')} error={errors.password} />
          <Link to="/forgot-password" className="mt-2 inline-block text-xs font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">Forgot password?</Link>
        </div>
        <Button type="submit" loading={busy} icon={LogIn} className="w-full justify-center">Sign in</Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
        New here? <Link to="/register" className="font-medium text-brand-600 hover:text-brand-700 dark:text-accent-400">Create an account</Link>
      </p>

      {import.meta.env.DEV && (
        <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-3.5 text-xs text-slate-500 dark:border-white/10 dark:text-slate-400">
          <p className="font-medium text-slate-600 dark:text-slate-300">Demo accounts (seed data)</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {[['User', 'demo@financetracker.test', 'Demo@12345'], ['Admin', 'admin@financetracker.test', 'Admin@12345']].map(([role, email, password]) => (
              <button key={role} type="button" onClick={() => setForm({ email, password })}
                className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-200 dark:bg-white/5 dark:text-slate-200 dark:hover:bg-white/10">
                Fill {role.toLowerCase()} login
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}
