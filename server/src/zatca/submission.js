import { Invoice } from '../models/Invoice.js';
import { ZatcaExchange } from '../models/ZatcaExchange.js';
import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { AuditLog } from '../models/AuditLog.js';
import { defaultZatcaClient } from './client.js';
import { decryptSecret } from './secretBox.js';
import { explainAll } from './messages.js';
import { parseXml } from './xml.js';
import * as dev from './devSwitches.js';

// Sending signed documents to ZATCA: standard invoices (and their notes) to Clearance, simplified ones to Reporting.
//
// Rules this file keeps (the ones from the brief, and from ZATCA's API descriptions):
//  - A document is sent exactly as it was signed: the same XML, hash, UUID and counter every time. Nothing is ever re-signed.
//  - Per company, documents go in the order they were generated (counter order). A document that has to wait for a retry
//    holds back the ones after it, so the chain is never sent out of order.
//  - Network errors, timeouts, 429 and 5xx: nothing is decided, the document stays Pending and is retried later, same document.
//  - A validation error (HTTP 400): Rejected. Never retried or resent. It keeps its counter and stays in the chain.
//  - "Already submitted" (208 for clearance, 409 for reporting): treated as accepted.
//  - Clearance switched off (303): the same document is submitted through Reporting.
//  - Sending does not look at the trial or at whether the company is suspended: issued documents are always sent.

let client = defaultZatcaClient;
let autoKick = true;
export function configureSubmission({ client: c, autoKick: k } = {}) {
  if (c) client = c;
  if (k !== undefined) autoKick = k;
}

export const PENDING = ['pending', 'pending_submission'];
const BACKOFF_SECONDS = [60, 120, 300, 600, 1200, 1800, 3600];
export const backoffMs = (attempts) => BACKOFF_SECONDS[Math.min(Math.max(attempts, 1), BACKOFF_SECONDS.length) - 1] * 1000;
const CREDENTIAL_RETRY_MS = 15 * 60 * 1000;
const LOCK_MS = 2 * 60 * 1000;
export const OVERDUE_AFTER_HOURS = 12;
export const REPORTING_LIMIT_HOURS = 24;



// the QR code inside a cleared document: the "QR" attachment
export function extractQr(xml) {
  try {
    const dom = parseXml(xml);
    const refs = dom.getElementsByTagName('cac:AdditionalDocumentReference');
    for (let i = 0; i < refs.length; i += 1) {
      const id = refs.item(i).getElementsByTagName('cbc:ID').item(0)?.textContent?.trim();
      if (id === 'QR') return refs.item(i).getElementsByTagName('cbc:EmbeddedDocumentBinaryObject').item(0)?.textContent?.trim() || '';
    }
  } catch { /* not readable */ }
  return '';
}

async function credentialsFor(companyId) {
  const ob = await ZatcaOnboarding.findOne({ companyId, status: 'connected' }).select('+productionSecretEncrypted productionCertificate');
  if (!ob?.productionCertificate || !ob.productionSecretEncrypted) return null;
  return { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) };
}

const channelOf = (inv) => inv.zatca.channel || (inv.invoiceType === 'standard' ? 'clearance' : 'reporting');

async function record(inv, attempt, channel, res, result, note = '') {
  const messages = explainAll([...(res.errors || []), ...(res.warnings || [])]);
  await ZatcaExchange.create({
    companyId: inv.companyId, invoiceId: inv._id, number: inv.number, attempt, channel, invoiceHash: inv.zatca.hash,
    requestAt: res.startedAt || new Date(), responseAt: res.endedAt || new Date(), httpStatus: res.httpStatus || 0,
    result, note: note || res.note || '', messages,
  });
  return messages;
}

// Sends one waiting document. Returns 'accepted' | 'rejected' | 'retry' | 'busy' | 'none'.
export async function sendOne(invoiceId, { now = dev.now() } = {}) {
  // claim it, so two senders (the minute timer and a manual run) never send the same document at once
  const inv = await Invoice.findOneAndUpdate(
    {
      _id: invoiceId,
      'zatca.status': { $in: PENDING },
      $or: [{ 'zatca.lockedUntil': { $exists: false } }, { 'zatca.lockedUntil': null }, { 'zatca.lockedUntil': { $lt: now } }],
    },
    { $set: { 'zatca.lockedUntil': new Date(now.getTime() + LOCK_MS), 'zatca.lastAttemptAt': now }, $inc: { 'zatca.attempts': 1 } },
    { new: true }
  );
  if (!inv) return 'busy';
  const attempt = inv.zatca.attempts;
  const release = { $unset: { 'zatca.lockedUntil': '' } };
  const stillWaiting = { _id: inv._id, 'zatca.status': { $in: PENDING } };

  const retryLater = async (ms) => {
    await Invoice.updateOne(stillWaiting, { $set: { 'zatca.nextAttemptAt': new Date(now.getTime() + ms) }, ...release });
    return 'retry';
  };

  let channel = channelOf(inv);
  if (dev.isUnreachable()) {
    await record(inv, attempt, channel, { httpStatus: 0, startedAt: now, endedAt: now }, 'simulated_down', 'Switched off for testing: ZATCA is pretended to be unreachable.');
    return retryLater(backoffMs(attempt));
  }

  let creds;
  try {
    creds = await credentialsFor(inv.companyId);
  } catch (err) {
    console.error('[SUPPORT] ZATCA credentials could not be read for company', String(inv.companyId));
    creds = null;
  }
  if (!creds) {
    await record(inv, attempt, channel, { httpStatus: 0, startedAt: now, endedAt: now }, 'credentials', 'This company has no usable ZATCA connection.');
    console.error(`[SUPPORT] ${inv.number}: no usable ZATCA connection for company ${inv.companyId}`);
    return retryLater(CREDENTIAL_RETRY_MS);
  }

  const call = (kind) => client.submitDocument({
    kind, ...creds, invoiceHash: inv.zatca.hash, uuid: inv.uuid,
    xmlBase64: Buffer.from(inv.zatca.xml, 'utf8').toString('base64'),
    clearanceStatus: kind === 'clearance' ? '1' : '0',
  });

  let res = await call(channel);
  let messages = await record(inv, attempt, channel, res, res.outcome);
  if (res.outcome === 'use_reporting') {
    // ZATCA says clearance is off: the same document goes through Reporting instead
    channel = 'reporting';
    await Invoice.updateOne(stillWaiting, { $set: { 'zatca.channel': 'reporting' } });
    res = await call('reporting');
    messages = await record(inv, attempt, channel, res, res.outcome);
  }

  const done = (status, extra = {}) => Invoice.updateOne(stillWaiting, {
    $set: { 'zatca.status': status, 'zatca.channel': channel, 'zatca.warnings': messages.filter((m) => m.type === 'WARNING'), ...extra },
    $unset: { 'zatca.lockedUntil': '', 'zatca.nextAttemptAt': '' },
  });

  if (res.outcome === 'accepted' || res.outcome === 'duplicate') {
    const status = channel === 'clearance' ? 'cleared' : 'reported';
    const set = { 'zatca.submittedAt': now, 'zatca.errors': [] };
    if (res.clearedXml) {
      set['zatca.clearedXml'] = res.clearedXml;
      set['zatca.clearedQr'] = extractQr(res.clearedXml);
    }
    if (res.outcome === 'duplicate') {
      set['zatca.duplicateAccepted'] = true;
      if (channel === 'clearance' && !res.clearedXml) set['zatca.clearedCopyMissing'] = true;
    }
    await done(status, set);
    return 'accepted';
  }
  if (res.outcome === 'rejected') {
    const errors = messages.filter((m) => m.type !== 'WARNING');
    const r = await done('rejected', { 'zatca.errors': errors.length ? errors : explainAll([{ type: 'ERROR', code: String(res.httpStatus), message: `ZATCA answered ${res.httpStatus}.` }]) });
    // a rejected credit note took no money back: its amount is free to credit again (once)
    if (r.modifiedCount && inv.docType === 'credit_note' && inv.originalInvoiceId) {
      await Invoice.updateOne({ _id: inv.originalInvoiceId, companyId: inv.companyId }, { $inc: { creditedHalalas: -Math.round(inv.totals.grandTotal * 100) } });
    }
    return 'rejected';
  }
  if (res.outcome === 'credentials') {
    console.error(`[SUPPORT] ${inv.number}: ZATCA did not accept the credentials of company ${inv.companyId} (HTTP ${res.httpStatus})`);
    return retryLater(CREDENTIAL_RETRY_MS);
  }
  return retryLater(backoffMs(attempt)); // retry: nothing was decided
}

// One company's waiting documents, in order. Stops at the first one that has to wait (its retry time is not here yet,
// or it could not be sent just now), so the ones after it never go ahead of it.
export async function processCompany(companyId, { now = dev.now(), max = 50 } = {}) {
  const summary = { sent: 0, accepted: 0, rejected: 0, waiting: 0 };
  for (let i = 0; i < max; i += 1) {
    const next = await Invoice.findOne({ companyId, 'zatca.status': { $in: PENDING } }).sort({ 'zatca.icv': 1 }).select('zatca.nextAttemptAt zatca.lockedUntil').lean();
    if (!next) break;
    if (next.zatca?.nextAttemptAt && next.zatca.nextAttemptAt > now) { summary.waiting += 1; break; }
    const r = await sendOne(next._id, { now });
    if (r === 'busy') break; // someone else is sending it right now
    summary.sent += 1;
    if (r === 'accepted') summary.accepted += 1;
    else if (r === 'rejected') summary.rejected += 1;
    else { summary.waiting += 1; break; }
  }
  return summary;
}

// the 12-hour alert: a simplified invoice still not reported 12 hours after it was issued
export async function checkOverdue({ now = dev.now() } = {}) {
  const limit = new Date(now.getTime() - OVERDUE_AFTER_HOURS * 3600 * 1000);
  const late = await Invoice.find({
    'zatca.status': { $in: PENDING }, 'zatca.channel': 'reporting', issuedAt: { $lte: limit }, 'zatca.overdueAlertedAt': { $exists: false },
  }).select('companyId number issuedAt');
  for (const inv of late) {
    const r = await Invoice.updateOne({ _id: inv._id, 'zatca.overdueAlertedAt': { $exists: false } }, { $set: { 'zatca.overdueAlertedAt': now } });
    if (!r.modifiedCount) continue;
    const hours = Math.floor((now - inv.issuedAt) / 3600000);
    // the owner sees it in the app (dashboard and ZATCA settings); support gets this line and the log entry
    console.error(`[SUPPORT] ${inv.number} of company ${inv.companyId} is still not reported to ZATCA ${hours} hours after it was issued (the limit is ${REPORTING_LIMIT_HOURS} hours).`);
    await AuditLog.create({ companyId: inv.companyId, action: 'zatca.overdue_alert', invoiceId: inv._id, invoiceNumber: inv.number, method: 'system', detail: `Not reported to ZATCA ${hours} hours after issue.` }).catch(() => {});
  }
  return late.length;
}

let running = false;
// The one entry point for sending: the minute timer calls it locally, and Vercel Cron can call it later.
export async function runZatcaJob({ now = dev.now() } = {}) {
  if (running) return { skipped: true };
  running = true;
  try {
    const companyIds = await Invoice.distinct('companyId', { 'zatca.status': { $in: PENDING }, $or: [{ 'zatca.nextAttemptAt': { $exists: false } }, { 'zatca.nextAttemptAt': null }, { 'zatca.nextAttemptAt': { $lte: now } }] });
    const total = { companies: companyIds.length, sent: 0, accepted: 0, rejected: 0, waiting: 0 };
    for (const id of companyIds) {
      const s = await processCompany(id, { now });
      for (const k of ['sent', 'accepted', 'rejected', 'waiting']) total[k] += s[k];
    }
    total.overdueAlerts = await checkOverdue({ now });
    return total;
  } finally {
    running = false;
  }
}

// right after a document is issued: send it without making the person wait
export function kick(companyId) {
  if (!autoKick) return;
  setImmediate(() => processCompany(companyId).catch((err) => console.error('ZATCA send failed:', err.message)));
}

// every minute, locally (not on Vercel: there the cron route does this)
export function startScheduler({ everyMs = 60000 } = {}) {
  if (process.env.VERCEL || process.env.STAGING === 'true') return null;
  const timer = setInterval(() => runZatcaJob().catch((err) => console.error('ZATCA job failed:', err.message)), everyMs);
  timer.unref?.();
  return timer;
}
