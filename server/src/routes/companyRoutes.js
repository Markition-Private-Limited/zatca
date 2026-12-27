import express, { Router } from 'express';
import { getCompany, updateCompany, uploadLogo, getLogo, deleteLogo } from '../controllers/companyController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/roles.js';
import { ROLES } from '../constants/roles.js';
import { wrap } from '../utils/http.js';

const router = Router();

// Any active role may view the company profile (used to show whether it's complete).
router.get('/', requireAuth, getCompany);

// Only the owner manages company/VAT settings.
router.put('/', requireAuth, requireRole(ROLES.OWNER), updateCompany);

// The logo is sent as the raw image (not a form): PNG or JPG, under 2 MB. Anything bigger is refused with 413.
router.put(
  '/logo',
  requireAuth,
  requireRole(ROLES.OWNER),
  express.raw({ type: ['image/png', 'image/jpeg'], limit: '2mb' }),
  wrap(uploadLogo)
);
router.delete('/logo', requireAuth, requireRole(ROLES.OWNER), wrap(deleteLogo));
router.get('/logo', requireAuth, wrap(getLogo));

export default router;
