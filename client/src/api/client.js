
const BASE = '/api';

// ?a=1&b=2 from an object, leaving out what is empty
export const qs = (params = {}) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== '' && v !== undefined && v !== null) p.set(k, v);
  const text = p.toString();
  return text ? `?${text}` : '';
};

// Addresses of the files the server makes (opened or downloaded by the browser itself, with the sign-in cookie)
export const files = {
  invoicePdf: (id, download) => `${BASE}/invoices/${id}/pdf${download ? '?download=1' : ''}`,
  invoiceQr: (id) => `${BASE}/invoices/${id}/qr.png`,
  invoicesExport: (params) => `${BASE}/invoices/export${qs(params)}`,
  vatExport: (params) => `${BASE}/reports/vat-summary/export${qs(params)}`,
  registerExport: (params) => `${BASE}/reports/register/export${qs(params)}`,
  logo: (stamp) => `${BASE}/company/logo?v=${stamp || ''}`,
};

// the logo goes up as the plain image, not as a form
async function uploadLogo(file) {
  const res = await fetch(`${BASE}/company/logo`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status, data });
  return data;
}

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

  // development mode only: the server answers "off" (and refuses the rest) everywhere else
  devStatus: () => request('/dev/status'),
  devLogin: () => request('/dev/login', { method: 'POST', body: {} }),
  forgotPassword: (body) => request('/auth/forgot-password', { method: 'POST', body }),
  resetPassword: (body) => request('/auth/reset-password', { method: 'POST', body }),

  zatcaStatus: () => request('/zatca/phase2'),
  zatcaStart: () => request('/zatca/phase2/start', { method: 'POST' }),
  zatcaOtp: (otp, industry) => request('/zatca/phase2/otp', { method: 'POST', body: { otp, industry } }),
  zatcaTests: () => request('/zatca/phase2/tests', { method: 'POST' }),
  zatcaFinish: () => request('/zatca/phase2/finish', { method: 'POST' }),
  zatcaRestart: () => request('/zatca/phase2/restart', { method: 'POST' }),
  zatcaRenew: (otp) => request('/zatca/phase2/renew', { method: 'POST', body: { otp } }),
  zatcaCertificate: () => request('/zatca/certificate'),
  notifications: () => request('/notifications'),
  notificationsRead: (ids) => request('/notifications/read', { method: 'POST', body: ids ? { ids } : {} }),

  getCompany: () => request('/company'),
  updateCompany: (body) => request('/company', { method: 'PUT', body }),

  listTeam: () => request('/team'),
  inviteTeammate: (body) => request('/team/invite', { method: 'POST', body }),
  acceptInvite: (body) => request('/team/accept-invite', { method: 'POST', body }),
  removeTeammate: (userId) => request(`/team/${userId}`, { method: 'DELETE' }),

  getVat: () => request('/vat'),

  listCustomers: () => request('/customers'),
  pickCustomers: (q = '', type = '') => request(`/customers/pick?q=${encodeURIComponent(q)}&type=${type}`),
  createCustomer: (body) => request('/customers', { method: 'POST', body }),
  updateCustomer: (id, body) => request(`/customers/${id}`, { method: 'PUT', body }),
  deactivateCustomer: (id) => request(`/customers/${id}/deactivate`, { method: 'POST' }),
  reactivateCustomer: (id) => request(`/customers/${id}/reactivate`, { method: 'POST' }),
  deleteCustomer: (id) => request(`/customers/${id}`, { method: 'DELETE' }),

  listItems: () => request('/items'),
  pickItems: (q = '') => request(`/items/pick?q=${encodeURIComponent(q)}`),
  createItem: (body) => request('/items', { method: 'POST', body }),
  updateItem: (id, body) => request(`/items/${id}`, { method: 'PUT', body }),
  deactivateItem: (id) => request(`/items/${id}/deactivate`, { method: 'POST' }),
  reactivateItem: (id) => request(`/items/${id}/reactivate`, { method: 'POST' }),
  deleteItem: (id) => request(`/items/${id}`, { method: 'DELETE' }),

  listInvoices: (params) => request(`/invoices${qs(params)}`),
  getInvoice: (id) => request(`/invoices/${id}`),
  createInvoice: (body) => request('/invoices', { method: 'POST', body }),
  updateInvoice: (id, body) => request(`/invoices/${id}`, { method: 'PUT', body }),
  deleteInvoice: (id) => request(`/invoices/${id}`, { method: 'DELETE' }),
  issueInvoice: (id) => request(`/invoices/${id}/issue`, { method: 'POST', body: {} }),
  createNote: (id, body) => request(`/invoices/${id}/notes`, { method: 'POST', body }),
  shareInvoice: (id) => request(`/invoices/${id}/share`, { method: 'POST', body: {} }),
  emailInvoice: (id, body) => request(`/invoices/${id}/email`, { method: 'POST', body }),
  getCorrection: (id) => request(`/invoices/${id}/correction`),
  getZatcaActivity: (id) => request(`/invoices/${id}/zatca-activity`),
  customerInvoices: (id) => request(`/customers/${id}/invoices`),

  dashboard: (month) => request(`/reports/dashboard${qs({ month })}`),
  vatSummary: (params) => request(`/reports/vat-summary${qs(params)}`),
  register: (params) => request(`/reports/register${qs(params)}`),

  uploadLogo,
  deleteLogo: () => request('/company/logo', { method: 'DELETE' }),

};
