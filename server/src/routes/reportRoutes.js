import { Router } from 'express';
import { dashboard, exportRegister, exportVatSummary, register, vatSummary } from '../controllers/reportController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { wrap } from '../utils/http.js';

const router = Router();

// the dashboard is for every role (a cashier sees only their own invoices); reports are not for cashiers
router.get('/dashboard', requireAuth, wrap(dashboard));
router.get('/vat-summary', requireAuth, requirePermission('reports', 'view'), wrap(vatSummary));
router.get('/vat-summary/export', requireAuth, requirePermission('exports', 'view'), wrap(exportVatSummary));
router.get('/register', requireAuth, requirePermission('reports', 'view'), wrap(register));
router.get('/register/export', requireAuth, requirePermission('exports', 'view'), wrap(exportRegister));

export default router;
