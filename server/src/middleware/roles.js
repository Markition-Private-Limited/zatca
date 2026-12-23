import { PERMISSIONS, ROLES } from '../constants/roles.js';

// requireRole(...roles) - allow only the listed roles.
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Forbidden' });
    }
    next();
  };
}

// requirePermission(resource, level) - checks the role/permission matrix.
// level 'manage' is satisfied by 'manage'/'manage_all'/'manage_own'; 'view' is satisfied by any non-'none' level.
export function requirePermission(resource, level) {
  return (req, res, next) => {
    const role = req.user?.role;
    const perm = PERMISSIONS[role]?.[resource] || 'none';

    const allowed =
      level === 'view'
        ? perm !== 'none'
        : ['manage', 'manage_all', 'manage_own'].includes(perm);

    if (!allowed) return res.status(403).json({ error: 'Forbidden' });
    req.permission = perm;
    next();
  };
}

// Cashiers may only act on invoices they created themselves.
export function scopeOwnInvoicesIfCashier(req, _res, next) {
  if (req.user?.role === ROLES.CASHIER) {
    req.invoiceFilter = { ...(req.invoiceFilter || {}), createdBy: req.user._id };
  }
  next();
}
