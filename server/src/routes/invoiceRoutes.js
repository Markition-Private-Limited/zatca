import { Router } from 'express';
import {
  createInvoice, createNote, deleteInvoice, emailInvoice, exportInvoices, getCorrection, getInvoice, invoicePdf, invoiceQr,
  issueInvoice, listInvoices, refuseVoid, shareInvoice, updateInvoice, zatcaActivity,
} from '../controllers/invoiceController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { requireCompanyComplete } from '../middleware/companyComplete.js';
import { wrap } from '../utils/http.js';

const router = Router();
const view = [requireAuth, requirePermission('invoices', 'view')];
const manage = [requireAuth, requirePermission('invoices', 'manage')];

router.get('/', ...view, wrap(listInvoices));
// must come before "/:id"
router.get('/export', requireAuth, requirePermission('exports', 'view'), wrap(exportInvoices));
router.get('/:id', ...view, wrap(getInvoice));
router.get('/:id/pdf', ...view, wrap(invoicePdf));
router.get('/:id/qr.png', ...view, wrap(invoiceQr));
router.get('/:id/correction', ...manage, wrap(getCorrection));
// the owner's list of every exchange with ZATCA about this document
router.get('/:id/zatca-activity', requireAuth, requirePermission('settings', 'manage'), wrap(zatcaActivity));

router.post('/', ...manage, requireCompanyComplete, wrap(createInvoice));
// PUT and PATCH both mean "edit": a draft can be edited, an issued one is refused and the attempt is logged
router.put('/:id', ...manage, wrap(updateInvoice));
router.patch('/:id', ...manage, wrap(updateInvoice));
router.delete('/:id', ...manage, wrap(deleteInvoice));
// There is no voiding or cancelling: an issued document is corrected only with a credit or debit note.
router.all('/:id/:action(void|cancel)', ...manage, wrap(refuseVoid));
router.post('/:id/issue', ...manage, wrap(issueInvoice));
router.post('/:id/notes', requireAuth, requirePermission('notes', 'manage'), wrap(createNote));
router.post('/:id/share', ...manage, wrap(shareInvoice));
router.post('/:id/email', ...manage, wrap(emailInvoice));

export default router;
