import { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AuthContext, ToastContext } from '../context/authContext.js';
import { formatCurrency } from '../utils/format.js';

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}

/** Currency formatter bound to the signed-in user's currency. */
export function useMoney() {
  const { user } = useAuth();
  const currency = user?.currency || 'INR';
  return useCallback((value, opts) => formatCurrency(value, currency, opts), [currency]);
}

/**
 * Load data from an async function. Re-runs when deps change; `reload()`
 * refetches without clearing the current data (no flicker).
 */
export function useApi(fetcher, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const fetcherRef = useRef(fetcher);
  // Runs before the fetch effect below, so the latest fetcher is always used.
  useEffect(() => { fetcherRef.current = fetcher; });
  const seq = useRef(0);

  const fetchNow = useCallback(() => {
    const id = ++seq.current;
    return fetcherRef.current()
      .then((data) => { if (id === seq.current) setState({ data, loading: false, error: null }); return data; })
      .catch((error) => { if (id === seq.current) setState((s) => ({ ...s, loading: false, error })); });
  }, []);

  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true }));
    return fetchNow();
  }, [fetchNow]);

  // On dependency change keep showing the previous data while the new request runs.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { fetchNow(); }, deps);

  return { ...state, reload: run, setData: (data) => setState((s) => ({ ...s, data: typeof data === 'function' ? data(s.data) : data })) };
}
