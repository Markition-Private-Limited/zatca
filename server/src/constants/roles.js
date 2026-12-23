export const ROLES = Object.freeze({
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  CASHIER: 'cashier',
  VIEWER: 'viewer',
});

export const ALL_ROLES = Object.values(ROLES);

// Permission matrix: what each role may do, used by middleware/roles.js.
// 'own_invoices' means a cashier may only act on invoices they created themselves.
export const PERMISSIONS = {
  [ROLES.OWNER]: {
    users: 'manage',
    billing: 'manage',
    settings: 'manage',
    invoices: 'manage_all',
    customers: 'manage',
    items: 'manage',
    reports: 'view',
  },
  [ROLES.ACCOUNTANT]: {
    users: 'none',
    billing: 'none',
    settings: 'none',
    invoices: 'manage_all',
    customers: 'manage',
    items: 'manage',
    reports: 'view',
  },
  [ROLES.CASHIER]: {
    users: 'none',
    billing: 'none',
    settings: 'none',
    invoices: 'manage_own',
    customers: 'none',
    items: 'none',
    reports: 'none',
  },
  [ROLES.VIEWER]: {
    users: 'none',
    billing: 'none',
    settings: 'none',
    invoices: 'view_all',
    customers: 'view',
    items: 'view',
    reports: 'view',
  },
};
