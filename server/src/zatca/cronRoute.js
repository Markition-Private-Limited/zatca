import crypto from 'node:crypto';
import { Router } from 'express';
import { wrap } from '../utils/http.js';
import { runZatcaJob } from './submission.js';

// The one entry point for sending to ZATCA, for a scheduler outside the app (Vercel Cron calls it with a GET and the header
// "Authorization: Bearer <CRON_SECRET>"). Without a CRON_SECRET of at least 16 characters it answers 403 to everyone.
// Locally the same job runs by itself every minute (see startScheduler), so nothing needs this address there.
function requireCron(req, res, next) {
  const secret = process.env.CRON_SECRET || '';
  if (secret.length < 16) return res.status(403).json({ error: 'The scheduled job is switched off.' });
  const got = String(req.headers.authorization || '');
  const want = `Bearer ${secret}`;
  const a = Buffer.from(got);
  const b = Buffer.from(want);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return res.status(401).json({ error: 'Not allowed.' });
  return next();
}

export function cronRoutes() {
  const router = Router();
  router.get('/zatca', requireCron, wrap(async (req, res) => res.json(await runZatcaJob())));
  return router;
}
