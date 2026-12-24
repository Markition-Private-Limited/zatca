// Central role/nav access config for the UI-shell module (Module 2).
// Mirrors, and must never loosen, the server-side permission matrix from Module 1
// (server/src/constants/roles.js) — this only controls what's shown/navigable client-side;
// the server remains the source of truth for what's actually allowed.

export const ROLES = {
  OWNER: 'owner',
  ACCOUNTANT: 'accountant',
  CASHIER: 'cashier',
  VIEWER: 'viewer',
};

// Screens a cashier can reach at all. Everything else is hidden from nav and
// redirected away from if typed directly in the URL (cashier must never reach
// settings, billing, user management, or other screens per Module 1).
// The invoice pages themselves only show a cashier their own invoices.
const cashierAllowed = (path) => path === '/' || path === '/invoices' || path.startsWith('/invoices/');

export function isViewer(role) {
  return role === ROLES.VIEWER;
}

export function canAccessRoute(role, path) {
  if (role === ROLES.CASHIER) return cashierAllowed(path);
  if (path === '/team') return role === ROLES.OWNER;
  if (path === '/company-setup') return role === ROLES.OWNER || role === ROLES.VIEWER;
  if (path === '/zatca-settings') return role !== ROLES.CASHIER;
  // invoices, customers, items, reports: owner/accountant/viewer (not cashier, handled above)
  return role !== ROLES.CASHIER;
}

export const NAV_SECTIONS = [
  {
    group: { en: 'Workspace', ar: 'مساحة العمل' },
    items: [
      { to: '/', en: 'Dashboard', ar: 'لوحة التحكم', icon: 'dashboard' },
      { to: '/invoices', en: 'Invoices', ar: 'الفواتير', icon: 'invoices' },
      { to: '/customers', en: 'Customers', ar: 'العملاء', icon: 'customers', hideFor: [ROLES.CASHIER] },
      { to: '/items', en: 'Items & services', ar: 'الأصناف والخدمات', icon: 'items', hideFor: [ROLES.CASHIER] },
      { to: '/reports', en: 'Reports', ar: 'التقارير', icon: 'reports', hideFor: [ROLES.CASHIER] },
    ],
  },
  {
    group: { en: 'Settings', ar: 'الإعدادات' },
    items: [
      { to: '/zatca-settings', en: 'ZATCA settings', ar: 'إعدادات الزكاة والضريبة', icon: 'shield', hideFor: [ROLES.CASHIER] },
      { to: '/company-setup', en: 'Company settings', ar: 'إعدادات الشركة', icon: 'gear', roles: [ROLES.OWNER, ROLES.VIEWER] },
      { to: '/team', en: 'Team & roles', ar: 'الفريق والأدوار', icon: 'team', roles: [ROLES.OWNER] },
    ],
  },
];
