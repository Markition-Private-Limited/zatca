import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { ALL_VAT_CATEGORIES, EXEMPTION_REASONS } from '../constants/vat.js';
import { getVatSettings } from '../utils/platformSettings.js';
import { wrap } from '../utils/http.js';

const router = Router();

// Read-only for every signed-in user (cashiers need the rate on invoices too). There is deliberately
// no route that changes the rate: it is a platform setting, not something a company can edit.
router.get(
  '/',
  requireAuth,
  wrap(async (_req, res) => {
    const { standardRate } = await getVatSettings();
    res.json({ standardRate, categories: ALL_VAT_CATEGORIES, exemptionReasons: EXEMPTION_REASONS });
  })
);

export default router;
