import { useCallback, useEffect, useState } from 'react';
import { accountApi, categoryApi } from '../services/financeService.js';

/** Accounts and categories used by forms and filters. */
export function useLookups() {
  const [accounts, setAccounts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const reload = useCallback(() => Promise.all([accountApi.list(), categoryApi.list()])
    .then(([a, c]) => { setAccounts(a.accounts); setCategories(c); setLoaded(true); })
    .catch(() => setLoaded(true)), []);

  useEffect(() => { reload(); }, [reload]);
  return { accounts, categories, loaded, reload };
}
