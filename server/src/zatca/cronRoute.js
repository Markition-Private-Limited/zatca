import { Router } from 'express';
import { wrap } from '../utils/http.js';
import { requireCron, runCron } from '../cron.js';

// The scheduler's addresses (see cron.js): both run the same single job.
export function cronRoutes() {
  const router = Router();
  router.get('/zatca', requireCron, wrap(runCron));
  router.get('/daily', requireCron, wrap(runCron)); // Vercel's own daily cron, the backup
  return router;
}
