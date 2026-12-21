import api from './api.js';

/** GET /api/health — returns the payload even when the API reports "degraded" (503). */
export async function fetchHealth() {
  try {
    const { data } = await api.get('/health');
    return data.data;
  } catch (err) {
    if (err.status === 503) {
      // The API is up but the database is not; re-request without throwing on 503.
      const { data } = await api.get('/health', { validateStatus: (s) => s === 503 });
      return data.data;
    }
    throw err;
  }
}
