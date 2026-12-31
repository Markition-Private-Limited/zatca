import { Invoice } from '../models/Invoice.js';
import { ROLES } from '../constants/roles.js';
import { escapeRegex, str } from './http.js';
import { shareState, zatcaStatusOf } from '../zatca/status.js';

export const NUMBER_PREFIX = { invoice: 'INV', credit_note: 'CN', debit_note: 'DN' };
export const formatNumber = (docType, sequence) => `${NUMBER_PREFIX[docType]}-${String(sequence).padStart(6, '0')}`;

// Saudi Arabia has no daylight saving: always UTC+3. Days, months and "this month" all mean Riyadh time.
export const RIYADH_OFFSET_HOURS = 3;
export const riyadhDayStart = (ymd) => new Date(`${ymd}T00:00:00+03:00`);
export const isYmd = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(riyadhDayStart(s).getTime());

// the day after `ymd`, as a start-of-day instant (so a range "to 2026-12-31" includes all of that day)
export function riyadhNextDayStart(ymd) {
  const d = riyadhDayStart(ymd);
  return new Date(d.getTime() + 24 * 3600 * 1000);
}

export function riyadhMonthStart(year, monthIndex) {
  return new Date(Date.UTC(year, monthIndex, 1) - RIYADH_OFFSET_HOURS * 3600 * 1000);
}

// { year, monthIndex } of "now" (or `date`) in Riyadh
export function riyadhYearMonth(date = new Date()) {
  const shifted = new Date(date.getTime() + RIYADH_OFFSET_HOURS * 3600 * 1000);
  return { year: shifted.getUTCFullYear(), monthIndex: shifted.getUTCMonth() };
}

// +1 for invoices and debit notes, -1 for credit notes (they take sales and VAT back)
export const signOf = (docType) => (docType === 'credit_note' ? -1 : 1);

// Every query about documents starts from this: the company, and for a cashier only their own.
export function scopeFor(req) {
  const filter = { companyId: req.user.companyId };
  if (req.user.role === ROLES.CASHIER) filter.createdBy = req.user._id;
  return filter;
}

// The list filter used by both the screen and the Excel export, so the file always matches what is shown.
export function listFilter(req) {
  const q = req.query || {};
  const filter = scopeFor(req);

  const search = str(q.q);
  if (search) {
    const rx = { $regex: escapeRegex(search.slice(0, 100)), $options: 'i' };
    filter.$or = [{ number: rx }, { 'buyer.nameEn': rx }, { 'buyer.nameAr': rx }, { 'buyer.vatNumber': rx }, { reference: rx }];
  }
  if (['invoice', 'credit_note', 'debit_note'].includes(q.docType)) filter.docType = q.docType;
  if (['standard', 'simplified'].includes(q.type)) filter.invoiceType = q.type;
  if (['draft', 'issued'].includes(q.status)) filter.status = q.status;
  // Phase 2 statuses: pending, cleared, reported, rejected
  if (['pending', 'cleared', 'reported', 'rejected'].includes(q.status)) {
    filter.status = 'issued';
    filter['zatca.status'] = q.status === 'pending' ? { $in: ['pending', 'pending_submission'] } : q.status;
  }

  const range = {};
  if (isYmd(q.from)) range.$gte = riyadhDayStart(q.from);
  if (isYmd(q.to)) range.$lt = riyadhNextDayStart(q.to);
  if (Object.keys(range).length) filter.docDate = range;

  const amount = {};
  const min = Number(q.minAmount);
  const max = Number(q.maxAmount);
  if (str(q.minAmount) !== '' && Number.isFinite(min)) amount.$gte = min;
  if (str(q.maxAmount) !== '' && Number.isFinite(max)) amount.$lte = max;
  if (Object.keys(amount).length) filter['totals.grandTotal'] = amount;

  return filter;
}

export const SUMMARY_FIELDS =
  'number docType invoiceType status docDate issuedAt createdBy buyer.nameEn buyer.nameAr buyer.vatNumber customerId totals.subtotal totals.totalVat totals.grandTotal originalNumber reference createdAt zatca.status zatca.channel zatca.overdueAlertedAt';

export function summarize(doc) {
  return {
    id: doc._id,
    number: doc.number || '',
    docType: doc.docType,
    invoiceType: doc.invoiceType,
    status: doc.status,
    date: doc.issuedAt || doc.docDate || doc.createdAt,
    customerNameEn: doc.buyer?.nameEn || '',
    customerNameAr: doc.buyer?.nameAr || '',
    customerVatNumber: doc.buyer?.vatNumber || '',
    customerId: doc.customerId || null,
    subtotal: doc.totals?.subtotal ?? 0,
    totalVat: doc.totals?.totalVat ?? 0,
    grandTotal: doc.totals?.grandTotal ?? 0,
    originalNumber: doc.originalNumber || '',
    reference: doc.reference || '',
    createdBy: doc.createdBy,
    // Phase 2: pending | cleared | reported | rejected (null for Phase 1 and drafts)
    zatcaStatus: doc.status === 'issued' ? zatcaStatusOf(doc.zatca) : null,
    shareable: shareState(doc).allowed,
  };
}

// Takes the next number. The number is found, then written together with the issue in ONE update that the
// database only accepts if no other document in this company has that number (a unique index). If two people
// issue at the same moment, one is refused and simply asks for the next number again. A number is only ever
// used by a write that succeeded, so there are no gaps, and never twice.
export async function withNextSequence(companyId, write, { maxAttempts = 300 } = {}) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const last = await Invoice.findOne({ companyId, sequence: { $type: 'number' } })
      .sort({ sequence: -1 })
      .select('sequence')
      .lean();
    const sequence = (last?.sequence || 0) + 1;
    try {
      return await write(sequence);
    } catch (err) {
      const clash = err?.code === 11000 && (err.keyPattern?.sequence || err.keyPattern?.['zatca.icv'] || /sequence|zatca\.icv/.test(err.message || ''));
      if (!clash) throw err;
      // someone else took this number first: wait a few milliseconds (a different time for each caller), try again
      await new Promise((r) => setTimeout(r, Math.random() * 8));
    }
  }
  throw new Error('Could not get the next invoice number. Please try again.');
}
