import { Router } from 'express';
import { createInvoice, listInvoices, getInvoice } from '../controllers/invoiceController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { requireCompanyComplete } from '../middleware/companyComplete.js';

const router = Router();

router.get('/', requireAuth, requirePermission('invoices', 'view'), listInvoices);
router.get('/:id', requireAuth, requirePermission('invoices', 'view'), getInvoice);
router.post(
  '/',
  requireAuth,
  requirePermission('invoices', 'manage'),
  requireCompanyComplete,
  createInvoice
);

export default router;
