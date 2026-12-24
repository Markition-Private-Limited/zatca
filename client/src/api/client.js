import { DEMO, demoApi } from '../demo.js';

const BASE = '/api';

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...options,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const api = {
  signup: (body) => request('/auth/signup', { method: 'POST', body }),
  login: (body) => request('/auth/login', { method: 'POST', body }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
  forgotPassword: (body) => request('/auth/forgot-password', { method: 'POST', body }),
  resetPassword: (body) => request('/auth/reset-password', { method: 'POST', body }),

  getCompany: () => request('/company'),
  updateCompany: (body) => request('/company', { method: 'PUT', body }),

  listTeam: () => request('/team'),
  inviteTeammate: (body) => request('/team/invite', { method: 'POST', body }),
  acceptInvite: (body) => request('/team/accept-invite', { method: 'POST', body }),
  removeTeammate: (userId) => request(`/team/${userId}`, { method: 'DELETE' }),

  listInvoices: () => request('/invoices'),
  createInvoice: (body) => request('/invoices', { method: 'POST', body }),

  ...(DEMO ? demoApi : {}),
};
