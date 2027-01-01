import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { decryptSecret } from './secretBox.js';
import { chooseSigningCertificate } from './issue.js';
import { certificateValidity } from './x509.js';
import * as dev from './devSwitches.js';

// When does the certificate a company actually SIGNS with run out?
//  - simulation and production: the production certificate
//  - sandbox: the compliance certificate (see the sandbox workaround in issue.js), because the sandbox's production
//    certificate is a fixed sample that does not belong to the company's key
// The date is read from the certificate itself, every time it is asked for. It is never stored, so it can never drift.
// (In local development only, a test can move the date: see devSwitches.setCertificateExpiry. That is in memory, never saved.)

export const DAY_MS = 24 * 60 * 60 * 1000;
export const REMINDER_DAYS = Object.freeze([30, 14, 3, 0]); // 0 = on the day it expires (and after)
export const WARN_DAYS = 14; // from here on the banner turns into an "expires in X days" warning

// the calendar day in Saudi time, e.g. "2031-12-31"
export const saudiDay = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Riyadh' });

// Days left are counted from the exact moment the certificate ends (a part of a day counts as a day left). 0 = expired.
export function describeExpiry(expiresAt, now = dev.now()) {
  const msLeft = new Date(expiresAt).getTime() - new Date(now).getTime();
  const daysLeft = msLeft <= 0 ? 0 : Math.ceil(msLeft / DAY_MS);
  const state = msLeft <= 0 ? 'expired' : msLeft <= WARN_DAYS * DAY_MS ? 'soon' : 'ok';
  return { expiresAt: new Date(expiresAt).toISOString(), msLeft, daysLeft, state };
}

// Which reminder is due? The most urgent one that has been reached (a company that first gets checked at 10 days left
// gets the 14-day reminder, not also the 30-day one).
export function dueMilestone(expiresAt, now = dev.now()) {
  const msLeft = new Date(expiresAt).getTime() - new Date(now).getTime();
  if (saudiDay(now) >= saudiDay(expiresAt)) return 0;
  if (msLeft <= 3 * DAY_MS) return 3;
  if (msLeft <= 14 * DAY_MS) return 14;
  if (msLeft <= 30 * DAY_MS) return 30;
  return null;
}

// What the screens may see. Returns null for a company that has no certificate yet.
export async function certificateSummary(companyId, { now = dev.now() } = {}) {
  const ob = await ZatcaOnboarding.findOne({ companyId, status: 'connected' }).select('+privateKeyEncrypted productionCertificate complianceCertificate environment');
  if (!ob?.productionCertificate || !ob.privateKeyEncrypted) return null;
  let chosen = null;
  try {
    chosen = chooseSigningCertificate(ob, decryptSecret(ob.privateKeyEncrypted));
  } catch {
    chosen = null;
  }
  if (!chosen) return { state: 'unknown', environment: ob.environment, kind: null, expiresAt: null, daysLeft: null, serial: '' };
  const v = certificateValidity(chosen.certificate);
  const expiresAt = dev.certificateExpiryOverride(companyId) || v.validTo;
  return {
    ...describeExpiry(expiresAt, now),
    kind: chosen.workaround ? 'compliance' : 'production', // which certificate this is (compliance = sandbox workaround)
    environment: ob.environment,
    serial: v.serial,
    startsAt: v.validFrom.toISOString(),
    milestone: dueMilestone(expiresAt, now),
  };
}
