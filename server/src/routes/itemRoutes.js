import { Router } from 'express';
import {
  listItems,
  pickItems,
  getItem,
  createItem,
  updateItem,
  deactivateItem,
  reactivateItem,
  deleteItem,
} from '../controllers/itemController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { wrap } from '../utils/http.js';

const router = Router();
router.use(requireAuth);

// The invoice picker: anyone who can create invoices (owner, accountant, cashier). Must come before '/:id'.
router.get('/pick', requirePermission('invoices', 'manage'), wrap(pickItems));

// The Items & services screen: owner and accountant manage, viewer only sees, cashier has no access.
router.get('/', requirePermission('items', 'view'), wrap(listItems));
router.get('/:id', requirePermission('items', 'view'), wrap(getItem));
router.post('/', requirePermission('items', 'manage'), wrap(createItem));
router.put('/:id', requirePermission('items', 'manage'), wrap(updateItem));
router.post('/:id/deactivate', requirePermission('items', 'manage'), wrap(deactivateItem));
router.post('/:id/reactivate', requirePermission('items', 'manage'), wrap(reactivateItem));
router.delete('/:id', requirePermission('items', 'manage'), wrap(deleteItem));

export default router;
