import crypto from 'node:crypto';
import { ZatcaOnboarding } from './models/ZatcaOnboarding.js';
import { pemFromBase64 } from './zatca/x509.js';
import { runZatcaJob } from './zatca/submission.js';

// Background work: ONE job. It runs from outside the app, never from timers inside it (a serverless function is not
// running between requests): cron-job.org calls GET /api/cron/zatca every 5 minutes, and Vercel's own daily cron calls
// /api/cron/daily as a backup. Both do exactly the same thing. Locally the same job runs every minute (startScheduler).
// The caller sends the secret in a header, "Authorization: Bearer <CRON_SECRET>", never in the address. Anything else,
// and any call while no CRON_SECRET is set, gets 401.
const sameText = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function requireCron(req, res, next) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return res.status(401).json({ error: 'Not allowed.' });
  // "Bearer", then one or more spaces, then the secret; spaces at the end are ignored. The secret itself must match exactly.
  const given = /^Bearer +(.*?) *$/.exec(String(req.headers.authorization || ''))?.[1] ?? '';
  if (!given || !sameText(given, secret)) return res.status(401).json({ error: 'Not allowed.' });
  return next();
}

const DAY = 24 * 60 * 60 * 1000;

// Certificates that expire within 30 days (or already have): one line per company in the log, no secrets.
export async function certificateReminders(now = new Date()) {
  const list = await ZatcaOnboarding.find({ status: 'connected' }).select('companyId productionCertificate complianceCertificate environment');
  const soon = [];
  for (const ob of list) {
    const cert = ob.complianceCertificate || ob.productionCertificate;
    if (!cert) continue;
    try {
      const x = new crypto.X509Certificate(pemFromBase64(cert));
      const left = Math.floor((new Date(x.validTo).getTime() - now.getTime()) / DAY);
      if (left <= 30) soon.push({ companyId: String(ob.companyId), daysLeft: left });
    } catch {
      // a certificate that can't be read is skipped here
    }
  }
  for (const s of soon) console.warn(`[REMINDER] ZATCA certificate for company ${s.companyId}: ${s.daysLeft} days left`);
  return { checked: list.length, expiringSoon: soon.length };
}

// The one job: send what is waiting (in order, with the retry rules), raise the 12-hour alerts, remind about certificates.
// A run that finds another one still going exits at once. It stops sending before the function's time limit.
export async function runJob() {
  const started = Date.now();
  const sending = await runZatcaJob();
  const certificates = sending.skipped ? undefined : await certificateReminders();
  const result = { ok: true, ms: Date.now() - started, sending, ...(certificates ? { certificates } : {}) };
  console.log('[CRON] done', JSON.stringify(result));
  return result;
}

export const runCron = async (req, res) => res.json(await runJob());
