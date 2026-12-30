import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { Input } from '../../components/ui/Form.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { authApi } from '../../services/financeService.js';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email)) { setError('Enter a valid email address'); return; }
    setBusy(true); setError('');
    try { setResult(await authApi.forgot({ email: email.trim() })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  };

  if (result) {
    // In development without an email service, the API returns the link.
    const devPath = result.devResetUrl ? new URL(result.devResetUrl).pathname + new URL(result.devResetUrl).search : null;
    return (
      <div>
        <span className="grid size-12 place-items-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400"><MailCheck className="size-6" aria-hidden="true" /></span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Check your email</h1>
        <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">{result.message} The link expires in {result.expiresInMinutes} minutes.</p>
        {devPath && (
          <div className="mt-5 rounded-xl border border-dashed border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <p className="font-medium">Development mode</p>
            <p className="mt-1">No mail server is configured, so the reset link is shown here (and printed in the API console).</p>
            <Link to={devPath} className="mt-2 inline-block font-semibold underline">Open reset link</Link>
          </div>
        )}
        <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-accent-400"><ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">Forgot your password?</h1>
      <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">Enter your email and we'll send you a link to reset it.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4">
        <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error} autoFocus />
        <Button type="submit" loading={busy} className="w-full justify-center">Send reset link</Button>
      </form>
      <Link to="/login" className="mt-6 inline-flex items-center gap-1.5 text-sm font-medium text-brand-600 dark:text-accent-400"><ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in</Link>
    </div>
  );
}
