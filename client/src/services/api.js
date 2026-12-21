import axios from 'axios';

/**
 * Shared Axios instance. In development VITE_API_BASE_URL is empty and Vite
 * proxies /api to Express; in production set it to the API origin.
 * Auth is an httpOnly cookie, so no token is ever stored in JavaScript.
 */
const api = axios.create({
  baseURL: `${import.meta.env.VITE_API_BASE_URL || ''}/api`,
  timeout: 20000,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
});

/** Normalise every error into { status, message, details } for the UI. */
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status ?? 0;
    const message =
      error.response?.data?.error?.message ||
      (status === 0 ? 'Cannot reach the server. Is the API running?' : error.message);
    // A 401 on anything except the session probe means the session ended.
    if (status === 401 && !error.config?.url?.startsWith('/auth/')) {
      window.dispatchEvent(new CustomEvent('auth:expired'));
    }
    return Promise.reject({ status, message, details: error.response?.data?.error?.details });
  },
);

export default api;

/** Unwraps { success, data, meta } responses. */
export const unwrap = (promise) => promise.then((r) => r.data.data);
export const unwrapWithMeta = (promise) => promise.then((r) => ({ data: r.data.data, meta: r.data.meta }));
