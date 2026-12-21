import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { KeyRound } from 'lucide-react';
import { PasswordInput } from '../../components/ui/Form.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { authApi } from '../../services/financeService.js';
import { useToast } from '../../hooks/useAuth.js';
import { PasswordChecklist, passwordRules } from './RegisterPage.jsx';

export default function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const toast = useToast();
  const [form, setForm] = useState({ password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!/^[a-f0-9]{64}$/.test(token)) {
    return (
      <div>
        <h1 className="text-2xl font-semibold text-slate-900 dark:text-white">Invalid reset link</h1>
        <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">This link is incomplete or has been altered.</p>
        <Link to="/forgot-password" className="mt-6 inline-block text-sm font-medium text-brand-600 dark:text-accent-400">Request a new link</Link>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    const errs = {};
    if (!passwordRules.every((r) => r.test(form.password))) errs.password = 'Password does not meet the requirements';
    if (form.confirm !== form.password) errs.confirm = 'Passwords do not match';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true); setError('');
    try {
      await authApi.reset({ token, password: form.password });
      toast.success('Password updated. Please sign in.');
      navigate('/login', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <span className="grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400"><KeyRound className="size-6" aria-hidden="true" /></span>
      <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Choose a new password</h1>
      {error && (
        <p role="alert" className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300">
          {error} <Link to="/forgot-password" className="font-semibold underline">Request a new link</Link>
        </p>
      )}
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <div>
          <PasswordInput label="New password" autoComplete="new-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} error={errors.password} autoFocus />
          <PasswordChecklist password={form.password} />
        </div>
        <PasswordInput label="Confirm new password" autoComplete="new-password" value={form.confirm} onChange={(e) => setForm((f) => ({ ...f, confirm: e.target.value }))} error={errors.confirm} />
        <Button type="submit" loading={busy} className="w-full justify-center">Update password</Button>
      </form>
    </div>
  );
}
