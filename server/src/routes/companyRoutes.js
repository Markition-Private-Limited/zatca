import { Router } from 'express';
import { getCompany, updateCompany } from '../controllers/companyController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { ROLES } from '../constants/roles.js';

const router = Router();

// Any active role may view the company profile (used to show whether it's complete).
router.get('/', requireAuth, getCompany);

// Only the owner manages company/VAT settings.
router.put('/', requireAuth, requireRole(ROLES.OWNER), updateCompany);

export default router;
