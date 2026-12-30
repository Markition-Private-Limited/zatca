import crypto from 'node:crypto';
import { Invoice } from './models/Invoice.js';
import { ZatcaOnboarding } from './models/ZatcaOnboarding.js';
import { certificateInfo, pemFromBase64 } from './zatca/x509.js';

// Background work. It runs from Vercel Cron Jobs (see vercel.json), never from timers inside the app: a serverless
// function is not running between requests, so a timer would never fire.
// Only Vercel can call it: Vercel sends "Authorization: Bearer <CRON_SECRET>" with every cron request. With no
// CRON_SECRET set, nobody can call it.
const sameText = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

export function requireCron(req, res, next) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return res.status(403).json({ error: 'Not available.' });
  if (!sameText(req.headers.authorization || '', `Bearer ${secret}`)) return res.status(401).json({ error: 'Not allowed.' });
  return next();
}

const DAY = 24 * 60 * 60 * 1000;

// Phase 2 documents waiting to be sent to ZATCA. Sending (B2C reporting and its retries) is a later module, so for now
// this only counts them, and the count is what that module will pick up.
export async function pendingReporting() {
  const waiting = await Invoice.countDocuments({ 'zatca.status': 'pending_submission' });
  return { waiting, note: 'Sending to ZATCA is not built yet; these are only counted.' };
}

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

export async function runDaily(req, res) {
  const started = Date.now();
  const result = { reporting: await pendingReporting(), certificates: await certificateReminders() };
  console.log('[CRON] daily done', JSON.stringify(result));
  return res.json({ ok: true, ms: Date.now() - started, ...result });
}
