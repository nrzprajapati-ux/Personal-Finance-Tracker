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
    const body = error.response?.data;
    // A reply that isn't our JSON envelope came from something other than the API
    // (e.g. a hosting platform's 404 page), so the request never reached Express.
    // Only trust error.message from our own envelope: Vercel's JSON 404 also has one.
    const notApi = status !== 0 && !(body && typeof body === 'object' && 'success' in body);
    const message =
      (!notApi && body?.error?.message) ||
      (status === 0
        ? 'Cannot reach the server. Is the API running?'
        : notApi
          ? `The server could not be reached (HTTP ${status} for ${error.config?.baseURL ?? ''}${error.config?.url ?? ''}). The API may not be deployed or its URL is misconfigured.`
          : error.message);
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
