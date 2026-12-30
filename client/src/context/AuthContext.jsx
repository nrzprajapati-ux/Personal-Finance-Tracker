import { useCallback, useEffect, useMemo, useState } from 'react';
import { AuthContext } from './authContext.js';
import { authApi, profileApi } from '../services/financeService.js';
import { useTheme } from '../hooks/useTheme.js';

/**
 * Session state. The JWT is in an httpOnly cookie, so the client only knows
 * who is signed in by asking /auth/me. Theme preference follows the account.
 */
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState('loading'); // loading | authenticated | anonymous
  const { setTheme } = useTheme();

  const applyUser = useCallback((u) => {
    setUser(u);
    setStatus(u ? 'authenticated' : 'anonymous');
    if (u?.theme) setTheme(u.theme);
  }, [setTheme]);

  useEffect(() => {
    let active = true;
    authApi.me()
      .then((d) => active && applyUser(d.user))
      .catch(() => active && applyUser(null));
    const onExpired = () => { setUser(null); setStatus('anonymous'); };
    window.addEventListener('auth:expired', onExpired);
    return () => { active = false; window.removeEventListener('auth:expired', onExpired); };
  }, [applyUser]);

  const login = useCallback(async (email, password) => {
    const d = await authApi.login({ email, password });
    applyUser(d.user);
    return d.user;
  }, [applyUser]);

  const register = useCallback(async (body) => {
    const d = await authApi.register(body);
    applyUser(d.user);
    return d; // { user, welcomeEmail }
  }, [applyUser]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => {});
    setUser(null);
    setStatus('anonymous');
  }, []);

  const updateProfile = useCallback(async (body) => {
    const d = await profileApi.update(body);
    setUser((u) => ({ ...u, ...d.user }));
    return d.user;
  }, []);

  const value = useMemo(
    () => ({ user, status, login, register, logout, updateProfile, setUser }),
    [user, status, login, register, logout, updateProfile],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
