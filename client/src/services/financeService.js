/** Thin wrappers around every REST endpoint. Pages never build URLs themselves. */
import api, { unwrap, unwrapWithMeta } from './api.js';

const clean = (params) => Object.fromEntries(Object.entries(params ?? {}).filter(([, v]) => v !== '' && v !== null && v !== undefined));

export const authApi = {
  me: () => unwrap(api.get('/auth/me')),
  login: (body) => unwrap(api.post('/auth/login', body)),
  register: (body) => unwrap(api.post('/auth/register', body)),
  logout: () => unwrap(api.post('/auth/logout')),
  forgot: (body) => unwrap(api.post('/auth/forgot-password', body)),
  reset: (body) => unwrap(api.post('/auth/reset-password', body)),
};

export const profileApi = {
  get: () => unwrap(api.get('/profile')),
  update: (body) => unwrap(api.put('/profile', body)),
  changePassword: (body) => unwrap(api.put('/profile/password', body)),
  remove: (body) => unwrap(api.delete('/profile', { data: body })),
};

export const categoryApi = {
  list: (type) => unwrap(api.get('/categories', { params: clean({ type }) })),
  create: (body) => unwrap(api.post('/categories', body)),
  update: (id, body) => unwrap(api.put(`/categories/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/categories/${id}`)),
};

export const accountApi = {
  list: (archived = false) => unwrap(api.get('/accounts', { params: archived ? { archived: 'true' } : {} })),
  create: (body) => unwrap(api.post('/accounts', body)),
  update: (id, body) => unwrap(api.put(`/accounts/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/accounts/${id}`)),
  transfer: (body) => unwrap(api.post('/accounts/transfer', body)),
};

export const transactionApi = {
  list: (params) => unwrapWithMeta(api.get('/transactions', { params: clean(params) })),
  get: (id) => unwrap(api.get(`/transactions/${id}`)),
  create: (body) => unwrap(api.post('/transactions', body)),
  update: (id, body) => unwrap(api.put(`/transactions/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/transactions/${id}`)),
  upload: (id, file) => {
    const fd = new FormData();
    fd.append('file', file);
    return unwrap(api.post(`/transactions/${id}/attachments`, fd, { headers: { 'Content-Type': 'multipart/form-data' } }));
  },
  attachmentUrl: (id) => `${import.meta.env.VITE_API_BASE_URL || ''}/api/attachments/${id}`,
  removeAttachment: (id) => unwrap(api.delete(`/attachments/${id}`)),
};

export const dashboardApi = { get: (month) => unwrap(api.get('/dashboard', { params: clean({ month }) })) };

export const budgetApi = {
  list: (month) => unwrap(api.get('/budgets', { params: clean({ month }) })),
  planner: (month) => unwrap(api.get('/budgets/planner', { params: clean({ month }) })),
  create: (body) => unwrap(api.post('/budgets', body)),
  update: (id, body) => unwrap(api.put(`/budgets/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/budgets/${id}`)),
  copy: (body) => unwrap(api.post('/budgets/copy', body)),
};

export const goalApi = {
  list: () => unwrap(api.get('/goals')),
  get: (id) => unwrap(api.get(`/goals/${id}`)),
  create: (body) => unwrap(api.post('/goals', body)),
  update: (id, body) => unwrap(api.put(`/goals/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/goals/${id}`)),
  contribute: (id, body) => unwrap(api.post(`/goals/${id}/contributions`, body)),
  removeContribution: (id, cid, deleteTransaction) =>
    unwrap(api.delete(`/goals/${id}/contributions/${cid}`, { params: deleteTransaction ? { delete_transaction: 'true' } : {} })),
};

export const loanApi = {
  list: () => unwrap(api.get('/loans')),
  get: (id) => unwrap(api.get(`/loans/${id}`)),
  calculate: (body) => unwrap(api.post('/loans/calculate', body)),
  create: (body) => unwrap(api.post('/loans', body)),
  update: (id, body) => unwrap(api.put(`/loans/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/loans/${id}`)),
  pay: (id, body) => unwrap(api.post(`/loans/${id}/payments`, body)),
  removePayment: (id, pid, deleteTransaction) =>
    unwrap(api.delete(`/loans/${id}/payments/${pid}`, { params: deleteTransaction ? { delete_transaction: 'true' } : {} })),
};

export const subscriptionApi = {
  list: () => unwrap(api.get('/subscriptions')),
  create: (body) => unwrap(api.post('/subscriptions', body)),
  update: (id, body) => unwrap(api.put(`/subscriptions/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/subscriptions/${id}`)),
};

export const recurringApi = {
  list: () => unwrap(api.get('/recurring')),
  upcoming: (days) => unwrap(api.get('/recurring/upcoming', { params: clean({ days }) })),
  create: (body) => unwrap(api.post('/recurring', body)),
  update: (id, body) => unwrap(api.put(`/recurring/${id}`, body)),
  remove: (id) => unwrap(api.delete(`/recurring/${id}`)),
  run: () => unwrap(api.post('/recurring/run')),
};

export const reportApi = {
  summary: (params) => unwrap(api.get('/reports/summary', { params: clean(params) })),
  yearly: (year) => unwrap(api.get('/reports/yearly', { params: clean({ year }) })),
  transactions: (params) => unwrapWithMeta(api.get('/reports/transactions', { params: clean(params) })),
  csvUrl: (params) => {
    const qs = new URLSearchParams(clean(params)).toString();
    return `${import.meta.env.VITE_API_BASE_URL || ''}/api/reports/export.csv${qs ? `?${qs}` : ''}`;
  },
};

export const insightsApi = { get: () => unwrap(api.get('/insights')) };

export const notificationApi = {
  list: (params) => unwrapWithMeta(api.get('/notifications', { params: clean(params) })),
  unreadCount: () => unwrap(api.get('/notifications/unread-count')),
  markRead: (id) => unwrap(api.patch(`/notifications/${id}/read`)),
  markAllRead: () => unwrap(api.post('/notifications/read-all')),
  remove: (id) => unwrap(api.delete(`/notifications/${id}`)),
};

export const adminApi = {
  stats: () => unwrap(api.get('/admin/stats')),
  users: (params) => unwrapWithMeta(api.get('/admin/users', { params: clean(params) })),
  setStatus: (id, status) => unwrap(api.patch(`/admin/users/${id}/status`, { status })),
  setRole: (id, role) => unwrap(api.patch(`/admin/users/${id}/role`, { role })),
  audit: (params) => unwrapWithMeta(api.get('/admin/audit', { params: clean(params) })),
};
