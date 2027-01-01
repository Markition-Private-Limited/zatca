import { Router } from 'express';
import { zatcaController } from '../controllers/zatcaController.js';
import { requireAuth } from '../middleware/auth.js';
import { requirePermission } from '../middleware/roles.js';
import { wrap } from '../utils/http.js';

// Owner only (the "settings" permission is manage for the owner and none for everyone else).
// There is deliberately no route that sets the phase: the company becomes Phase 2 only inside the final step.
export function zatcaRoutes(deps = {}) {
  const router = Router();
  const c = zatcaController(deps);
  const owner = [requireAuth, requirePermission('settings', 'manage')];
  router.get('/phase2', ...owner, wrap(c.status));
  router.get('/certificate', requireAuth, wrap(c.certificate)); // dates only, no permission needed beyond being signed in
  router.post('/phase2/start', ...owner, wrap(c.start));
  router.post('/phase2/otp', ...owner, wrap(c.otp));
  router.post('/phase2/tests', ...owner, wrap(c.tests));
  router.post('/phase2/finish', ...owner, wrap(c.finish));
  router.post('/phase2/restart', ...owner, wrap(c.restart));
  router.post('/phase2/renew', ...owner, wrap(c.renew));
  return router;
}
