import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';
import { Card } from '../components/ui/Card.jsx';

export default function NotFoundPage() {
  return (
    <Card className="mx-auto mt-10 max-w-md p-10 text-center">
      <Compass className="mx-auto size-12 animate-spin-slow text-brand-500" aria-hidden="true" />
      <h1 className="mt-4 font-display text-2xl font-bold text-navy dark:text-white">Page not found</h1>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">The page you are looking for doesn't exist or has moved.</p>
      <Link to="/" className="mt-6 inline-flex rounded-xl bg-gradient-to-b from-brand-500 to-brand-600 px-4 py-2 text-sm font-medium text-white shadow-[var(--shadow-glow)] transition hover:-translate-y-0.5 hover:brightness-110">Go home</Link>
    </Card>
  );
}
