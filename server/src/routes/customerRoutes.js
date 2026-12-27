import { Router } from 'express';
import {
  listCustomers,
  pickCustomers,
  getCustomer,
  createCustomer,
  updateCustomer,
  deactivateCustomer,
  reactivateCustomer,
  deleteCustomer,
} from '../controllers/customerController.js';
import { customerInvoices } from '../controllers/invoiceController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { wrap } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

// The invoice picker: anyone who can create invoices (owner, accountant, cashier). Must come before '/:id'.
router.get('/pick', requirePermission('invoices', 'manage'), wrap(pickCustomers));

// The Customers screen: owner and accountant manage, viewer only sees, cashier has no access.
router.get('/', requirePermission('customers', 'view'), wrap(listCustomers));
router.get('/:id', requirePermission('customers', 'view'), wrap(getCustomer));
router.get('/:id/invoices', requirePermission('customers', 'view'), wrap(customerInvoices));
router.post('/', requirePermission('customers', 'manage'), wrap(createCustomer));
router.put('/:id', requirePermission('customers', 'manage'), wrap(updateCustomer));
router.post('/:id/deactivate', requirePermission('customers', 'manage'), wrap(deactivateCustomer));
router.post('/:id/reactivate', requirePermission('customers', 'manage'), wrap(reactivateCustomer));
router.delete('/:id', requirePermission('customers', 'manage'), wrap(deleteCustomer));

export default router;
