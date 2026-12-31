import crypto from 'node:crypto';
import ExcelJS from 'exceljs';
import { Invoice, INVOICE_TYPES } from '../models/Invoice.js';
import { Company } from '../models/Company.js';
import { User } from '../models/User.js';
import { loadSigningMaterial, sealPhase2 } from '../zatca/issue.js';
import { kick } from '../zatca/submission.js';
import { shareState, SHARE_REFUSAL, zatcaStatusOf } from '../zatca/status.js';
import { headline } from '../zatca/messages.js';
import { ZatcaExchange } from '../models/ZatcaExchange.js';
import { PERMISSIONS, ROLES } from '../constants/roles.js';
import { MAX_REASON_DETAILS, NOTE_REASON_BY_CODE, reasonText } from '../constants/noteReasons.js';
import { audit } from '../models/AuditLog.js';
import { getVatSettings } from '../utils/platformSettings.js';
import { HttpError, isObjectId, str, validationFailed } from '../utils/http.js';
import { checkBuyer, resolveBuyer, resolveLines, withFigures } from '../utils/invoiceBuild.js';
import { buildPhase1Qr, qrPng } from '../utils/qr.js';
import { renderInvoicePdf, titleFor } from '../utils/invoicePdf.js';
import { isValidEmail } from '../utils/validators.js';
import { sendEmail } from '../utils/email.js';
import { formatNumber, listFilter, scopeFor, summarize, SUMMARY_FIELDS, withNextSequence } from '../utils/invoiceHelpers.js';

// ---------- small helpers

const sellerSnapshot = (company) => ({
  nameEn: company.legalNameEn,
  nameAr: company.legalNameAr,
  vatNumber: company.vatNumber,
  crNumber: company.crNumber,
  idType: '',
  idNumber: '',
  address: { ...company.address.toObject(), country: company.address.country || 'SA' },
  phone: '',
  email: '',
});

const publicBase = (req) => process.env.PUBLIC_BASE_URL || `${req.protocol}://${req.get('host')}`;
const shareUrl = (req, token) => `${publicBase(req)}/api/public/invoices/${token}/pdf`;

// Finds one document of the caller's company. A cashier may only touch their own: someone else's is refused (403).
async function findOwn(req, id) {
  if (!isObjectId(id)) throw new HttpError(404, 'Invoice not found.');
  const doc = await Invoice.findOne({ _id: id, companyId: req.user.companyId });
  if (!doc) throw new HttpError(404, 'Invoice not found.');
  if (req.user.role === ROLES.CASHIER && !doc.createdBy.equals(req.user._id)) throw new HttpError(403, 'Forbidden');
  return doc;
}

async function loadCompany(req, { logo = false } = {}) {
  const q = Company.findById(req.user.companyId);
  if (logo) q.select('+logo');
  const company = await q;
  if (!company) throw new HttpError(404, 'Company not found.');
  return company;
}

function requireIssuable(company) {
  const bad = company.addressProblems();
  if (Object.keys(bad).length) {
    throw new HttpError(409, {
      code: 'SELLER_ADDRESS_INVALID',
      error: 'The company address breaks the Saudi address rules. Fix it in Company settings before issuing.',
      fields: bad,
    });
  }
  if (!company.isProfileComplete()) {
    throw new HttpError(409, {
      code: 'PROFILE_INCOMPLETE',
      error: 'Company profile is incomplete. VAT number, CR number, legal names and address are required before invoices can be issued.',
    });
  }
  // After the free trial, with no subscription, people can still view and download, but not issue.
  if (!company.isTrialActive()) {
    throw new HttpError(403, {
      code: 'TRIAL_ENDED',
      error: 'Your free trial has ended. You can still view and download your documents, but you can’t issue new ones.',
    });
  }
}

function qrFor(company, issuedAt, totals) {
  try {
    return buildPhase1Qr({
      sellerName: company.legalNameAr || company.legalNameEn,
      vatNumber: company.vatNumber,
      issuedAt,
      grandTotal: totals.grandTotal,
      totalVat: totals.totalVat,
    });
  } catch {
    throw new HttpError(409, 'The company’s legal name is too long to fit in the QR code. Shorten it in Company settings.');
  }
}

async function issuerEmails(companyId, docs) {
  const ids = [...new Set(docs.map((d) => String(d.createdBy)).filter(Boolean))];
  const users = await User.find({ _id: { $in: ids }, companyId }).select('email').lean();
  return Object.fromEntries(users.map((u) => [String(u._id), u.email]));
}

// what the screens may know about ZATCA and one document: never the signed XML's secrets (there are none), and the cleared XML only on demand
function zatcaView(o, req) {
  const z = o.zatca;
  const status = zatcaStatusOf(z);
  const owner = PERMISSIONS[req.user?.role]?.settings === 'manage';
  return {
    icv: z.icv,
    status,
    channel: z.channel || (o.invoiceType === 'standard' ? 'clearance' : 'reporting'),
    signedAt: z.signedAt,
    submittedAt: z.submittedAt,
    attempts: z.attempts || 0,
    nextAttemptAt: status === 'pending' ? z.nextAttemptAt : undefined,
    warnings: z.warnings || [],
    errors: z.errors || [],
    headline: headline(z.errors || []),
    duplicateAccepted: Boolean(z.duplicateAccepted),
    clearedCopyMissing: Boolean(z.clearedCopyMissing),
    overdue: status === 'pending' && Boolean(z.overdueAlertedAt),
    activityVisible: owner,
  };
}

async function detailOf(req, doc) {
  const o = doc.toObject();
  const out = {
    ...o,
    id: o._id,
    shareUrl: o.shareToken ? shareUrl(req, o.shareToken) : null,
    shareToken: undefined,
    remainingToCredit: null,
    creditedTotal: (o.creditedHalalas || 0) / 100,
    creditedHalalas: undefined,
    relatedNotes: [],
    createdByEmail: (await issuerEmails(o.companyId, [o]))[String(o.createdBy)] || '',
    // the internal note is for workspace people who can see notes (not cashiers)
    internalNote: PERMISSIONS[req.user?.role]?.notes && PERMISSIONS[req.user.role].notes !== 'none' ? o.internalNote : undefined,
    zatca: o.zatca ? zatcaView(o, req) : undefined,
    share: shareState(o),
  };
  if (o.correctionOf) out.correctionOfNumber = (await Invoice.findById(o.correctionOf).select('number').lean())?.number || '';
  if (o.zatca && zatcaStatusOf(o.zatca) === 'rejected') {
    const fix = await Invoice.findOne({ companyId: o.companyId, correctionOf: o._id }).select('number').lean();
    out.correctedByNumber = fix?.number || '';
    out.correctedById = fix?._id || null;
  }
  if (o.status === 'issued' && o.docType === 'invoice') {
    const grandH = Math.round(o.totals.grandTotal * 100);
    out.remainingToCredit = (grandH - (o.creditedHalalas || 0)) / 100;
    const related = await Invoice.find({ companyId: o.companyId, originalInvoiceId: o._id }).select(SUMMARY_FIELDS).sort({ sequence: 1 }).lean();
    out.relatedNotes = related.map(summarize);
  }
  return out;
}

const MAX_REF = 100;
const MAX_NOTES = 1000;

// ---------- list, export, one

export async function listInvoices(req, res) {
  const filter = listFilter(req);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 25));
  const [docs, total] = await Promise.all([
    Invoice.find(filter).select(SUMMARY_FIELDS).sort({ docDate: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Invoice.countDocuments(filter),
  ]);
  const who = await issuerEmails(req.user.companyId, docs);
  return res.json({ invoices: docs.map((d) => ({ ...summarize(d), createdByEmail: who[String(d.createdBy)] || '' })), total, page, limit });
}

export async function exportInvoices(req, res) {
  const filter = listFilter(req);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', 'attachment; filename="invoices.xlsx"');
  const wb = new ExcelJS.stream.xlsx.WorkbookWriter({ stream: res, useStyles: true });
  const ws = wb.addWorksheet('Invoices');
  ws.columns = [
    { header: 'Number', key: 'number', width: 16 },
    { header: 'Document', key: 'doc', width: 14 },
    { header: 'Type', key: 'type', width: 12 },
    { header: 'Status', key: 'status', width: 10 },
    { header: 'Date', key: 'date', width: 20 },
    { header: 'Customer', key: 'customer', width: 30 },
    { header: 'Customer VAT number', key: 'vat', width: 20 },
    { header: 'Subtotal (excl. VAT)', key: 'subtotal', width: 18 },
    { header: 'VAT', key: 'totalVat', width: 12 },
    { header: 'Total (incl. VAT)', key: 'grand', width: 18 },
    { header: 'Original invoice', key: 'orig', width: 16 },
    { header: 'Reference', key: 'ref', width: 20 },
    { header: 'Created by', key: 'by', width: 28 },
  ];
  const who = Object.fromEntries((await User.find({ companyId: req.user.companyId }).select('email').lean()).map((u) => [String(u._id), u.email]));
  ws.getRow(1).font = { bold: true };
  const cursor = Invoice.find(filter).select(SUMMARY_FIELDS).sort({ docDate: -1, _id: -1 }).lean().cursor();
  const DOC = { invoice: 'Invoice', credit_note: 'Credit note', debit_note: 'Debit note' };
  for await (const d of cursor) {
    const s = summarize(d);
    ws
      .addRow({
        number: s.number || '(draft)',
        doc: DOC[s.docType],
        type: s.invoiceType === 'standard' ? 'Standard' : 'Simplified',
        status: s.zatcaStatus ? s.zatcaStatus[0].toUpperCase() + s.zatcaStatus.slice(1) : s.status === 'issued' ? 'Issued' : 'Draft',
        date: new Date(s.date).toISOString().slice(0, 19).replace('T', ' '),
        customer: s.customerNameEn || s.customerNameAr,
        vat: s.customerVatNumber,
        subtotal: s.subtotal,
        totalVat: s.totalVat,
        grand: s.grandTotal,
        orig: s.originalNumber,
        ref: s.reference,
        by: who[String(s.createdBy)] || '',
      })
      .commit();
  }
  ws.commit();
  await wb.commit();
}

export async function getInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  return res.json({ invoice: await detailOf(req, doc) });
}

// ---------- drafts

async function readDraftBody(req, body, { existing } = {}) {
  const errors = {};
  const invoiceType = str(body.invoiceType);
  if (!INVOICE_TYPES.includes(invoiceType)) errors.invoiceType = 'Choose standard or simplified.';
  const { buyer, customerId } = await resolveBuyer({ companyId: req.user.companyId, body, invoiceType, existing, errors });
  const { lines, itemIds } = await resolveLines({ companyId: req.user.companyId, body, existing, errors });
  const reference = str(body.reference);
  const notes = str(body.notes);
  if (reference.length > MAX_REF) errors.reference = `At most ${MAX_REF} characters.`;
  if (notes.length > MAX_NOTES) errors.notes = `At most ${MAX_NOTES} characters.`;
  return { errors, invoiceType, buyer, customerId, lines, itemIds, reference, notes };
}

export async function createInvoice(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const parsed = await readDraftBody(req, body);
  const correctionOf = await resolveCorrection(req, body.correctionOf, { docType: 'invoice' }, parsed.errors);
  if (Object.keys(parsed.errors).length) return validationFailed(res, parsed.errors);

  const { standardRate } = await getVatSettings();
  const { lines, totals } = withFigures(parsed.lines, standardRate);
  const draft = await Invoice.create({
    companyId: req.user.companyId,
    createdBy: req.user._id,
    status: 'draft',
    docType: 'invoice',
    invoiceType: parsed.invoiceType,
    buyer: parsed.buyer,
    customerId: parsed.customerId,
    itemIds: parsed.itemIds,
    lines,
    totals,
    reference: parsed.reference,
    notes: parsed.notes,
    ...(correctionOf ? { correctionOf } : {}),
  });
  await audit(req, 'invoice.draft_created', draft, correctionOf ? 'A corrected copy of a rejected document.' : '');

  if (body.issue === true) {
    const issued = await issueDraft(req, draft);
    return res.status(201).json({ invoice: await detailOf(req, issued) });
  }
  return res.status(201).json({ invoice: await detailOf(req, draft) });
}

export async function updateInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  if (doc.status !== 'draft') {
    await audit(req, 'invoice.edit_refused', doc, 'Tried to change an issued document.');
    throw new HttpError(409, 'An issued invoice can’t be edited. To correct it, issue a credit or debit note.');
  }
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const parsed = await readDraftBody(req, body, { existing: doc });
  if (Object.keys(parsed.errors).length) return validationFailed(res, parsed.errors);

  const { standardRate } = await getVatSettings();
  const { lines, totals } = withFigures(parsed.lines, standardRate);
  const set = {
    invoiceType: parsed.invoiceType,
    buyer: parsed.buyer,
    itemIds: parsed.itemIds,
    lines,
    totals,
    reference: parsed.reference,
    notes: parsed.notes,
  };
  const update = parsed.customerId ? { $set: { ...set, customerId: parsed.customerId } } : { $set: set, $unset: { customerId: '' } };
  // the filter says "still a draft": if it was issued a moment ago, nothing is written
  const updated = await Invoice.findOneAndUpdate({ _id: doc._id, companyId: doc.companyId, status: 'draft' }, update, { new: true });
  if (!updated) {
    await audit(req, 'invoice.edit_refused', doc, 'Tried to change a document that was just issued.');
    throw new HttpError(409, 'This invoice was issued while you were editing it, so it can’t be changed.');
  }
  if (body.issue === true) {
    const issued = await issueDraft(req, updated);
    return res.json({ invoice: await detailOf(req, issued) });
  }
  return res.json({ invoice: await detailOf(req, updated) });
}

// Nothing is ever voided or cancelled: an issued document stays as it is and is corrected with a credit or debit note.
export async function refuseVoid(req, res) {
  const doc = await findOwn(req, req.params.id);
  await audit(req, 'invoice.void_refused', doc, `Tried to ${req.params.action} ${doc.number || 'a draft'}.`);
  throw new HttpError(409, 'Documents can’t be voided or cancelled. To correct an issued invoice, issue a credit or debit note.');
}

export async function deleteInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  if (doc.status !== 'draft') {
    await audit(req, 'invoice.delete_refused', doc, 'Tried to delete an issued document.');
    throw new HttpError(409, 'An issued invoice can’t be deleted.');
  }
  const result = await Invoice.deleteOne({ _id: doc._id, companyId: doc.companyId, status: 'draft' });
  if (result.deletedCount === 0) {
    await audit(req, 'invoice.delete_refused', doc, 'Tried to delete a document that was just issued.');
    throw new HttpError(409, 'This invoice was issued a moment ago, so it can’t be deleted.');
  }
  await audit(req, 'invoice.draft_deleted', doc);
  return res.json({ ok: true });
}

// ---------- rejected documents: a corrected NEW document, never a change to the rejected one

// `id` must be a document of this company that ZATCA rejected, of the same kind, and not already corrected
async function resolveCorrection(req, id, { docType, originalInvoiceId }, errors) {
  if (id === undefined || id === null || id === '') return null;
  const rejected = isObjectId(String(id)) ? await Invoice.findOne({ _id: id, companyId: req.user.companyId }) : null;
  const bad = (msg) => { errors.correctionOf = msg; return null; };
  if (!rejected || zatcaStatusOf(rejected.zatca) !== 'rejected') return bad('Only a document that ZATCA rejected can be corrected this way.');
  if (rejected.docType !== docType) return bad('A correction must be the same kind of document as the rejected one.');
  if (originalInvoiceId && !rejected.originalInvoiceId?.equals(originalInvoiceId)) return bad('A corrected note must belong to the same invoice as the rejected one.');
  const already = await Invoice.findOne({ companyId: rejected.companyId, correctionOf: rejected._id }).select('number zatca.status status').lean();
  if (already && zatcaStatusOf(already.zatca) !== 'rejected') return bad(`Already corrected${already.number ? ` by ${already.number}` : ''}.`);
  return rejected._id;
}

// what the new document should start with: the rejected one's customer, lines and (for notes) reason
export async function getCorrection(req, res) {
  const doc = await findOwn(req, req.params.id);
  if (doc.status !== 'issued' || zatcaStatusOf(doc.zatca) !== 'rejected') throw new HttpError(409, 'Only a document that ZATCA rejected can be corrected this way.');
  const o = doc.toObject();
  return res.json({
    from: { id: o._id, number: o.number },
    docType: o.docType,
    invoiceType: o.invoiceType,
    customerId: o.customerId || null,
    buyer: o.buyer,
    lines: o.lines.map((l) => ({ itemId: l.itemId || null, nameEn: l.nameEn, nameAr: l.nameAr, unit: l.unit, quantity: l.quantity, unitPrice: l.unitPrice, discount: l.discount, vatCategory: l.vatCategory, exemptionReasonCode: l.exemptionReasonCode, exemptionReasonEn: l.exemptionReasonEn, exemptionReasonAr: l.exemptionReasonAr })),
    reference: o.reference || '',
    notes: o.notes || '',
    originalInvoiceId: o.originalInvoiceId || null,
    originalNumber: o.originalNumber || '',
    reasonCode: o.reasonCode || '',
    reasonDetails: o.reasonDetails || '',
  });
}

// every exchange with ZATCA about one document, for the owner
export async function zatcaActivity(req, res) {
  const doc = await findOwn(req, req.params.id);
  const rows = await ZatcaExchange.find({ companyId: doc.companyId, invoiceId: doc._id }).sort({ requestAt: 1, _id: 1 }).lean();
  return res.json({
    number: doc.number,
    status: zatcaStatusOf(doc.zatca),
    exchanges: rows.map((r) => ({ id: r._id, attempt: r.attempt, channel: r.channel, requestAt: r.requestAt, responseAt: r.responseAt, httpStatus: r.httpStatus, result: r.result, note: r.note, messages: r.messages })),
  });
}

// ---------- issuing

async function issueDraft(req, draft) {
  const company = await loadCompany(req);
  requireIssuable(company);

  // Use the saved customer's details as they are right now; otherwise the buyer typed on the draft.
  const errors = {};
  let buyer = draft.buyer.toObject();
  let customerId = draft.customerId;
  if (draft.customerId) {
    const r = await resolveBuyer({ companyId: company._id, body: { customerId: String(draft.customerId) }, invoiceType: draft.invoiceType, existing: draft, errors });
    buyer = r.buyer;
    customerId = r.customerId;
  } else {
    checkBuyer(buyer, draft.invoiceType, errors);
  }
  if (Object.keys(errors).length) throw new HttpError(400, { error: 'Please correct the highlighted fields.', fields: errors });

  const rawLines = draft.lines.map((l) => {
    const o = l.toObject();
    return { itemId: o.itemId, nameEn: o.nameEn, nameAr: o.nameAr, unit: o.unit, quantity: o.quantity, unitPrice: o.unitPrice, discount: o.discount, vatCategory: o.vatCategory, exemptionReasonCode: o.exemptionReasonCode, exemptionReasonEn: o.exemptionReasonEn, exemptionReasonAr: o.exemptionReasonAr };
  });
  if (rawLines.length === 0) throw new HttpError(400, { error: 'Please correct the highlighted fields.', fields: { lines: 'Add at least one line.' } });

  const { standardRate } = await getVatSettings();
  const { lines, totals } = withFigures(rawLines, standardRate);
  const issuedAt = new Date();
  const uuid = crypto.randomUUID();
  const qr = qrFor(company, issuedAt, totals);
  const seller = sellerSnapshot(company);
  // a Phase 2 company signs every document; a Phase 1 company does exactly what it always did
  const material = company.zatcaPhase === 2 ? await loadSigningMaterial(company._id) : null;

  const issued = await withNextSequence(company._id, async (sequence) => {
    const set = {
      status: 'issued',
      sequence,
      number: formatNumber('invoice', sequence),
      uuid,
      issuedAt,
      docDate: issuedAt,
      seller,
      buyer,
      lines,
      totals,
      qr,
      standardRatePercent: standardRate,
      itemIds: rawLines.filter((l) => l.itemId).map((l) => l.itemId),
    };
    if (customerId) set.customerId = customerId;
    if (material) {
      const sealed = await sealPhase2(company._id, material, {
        number: set.number, uuid, issuedAt, docType: 'invoice', invoiceType: draft.invoiceType, seller, buyer, lines, totals, reason: '', originalNumber: '',
      });
      set.qr = sealed.qr;
      set.zatca = sealed.zatca;
    }
    const update = customerId ? { $set: set } : { $set: set, $unset: { customerId: '' } };
    // only a draft can be turned into an issued document, and only once
    const doc = await Invoice.findOneAndUpdate({ _id: draft._id, companyId: company._id, status: 'draft' }, update, { new: true });
    if (!doc) throw new HttpError(409, 'This invoice is already issued, or it no longer exists.');
    return doc;
  });
  await audit(req, 'invoice.issued', issued);
  if (issued.zatca) kick(issued.companyId);
  return issued;
}

export async function issueInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  if (doc.status !== 'draft') throw new HttpError(409, 'This invoice is already issued.');
  const issued = await issueDraft(req, doc);
  return res.json({ invoice: await detailOf(req, issued) });
}

// ---------- credit and debit notes

export async function createNote(req, res) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const original = await findOwn(req, req.params.id);
  if (original.docType !== 'invoice' || original.status !== 'issued') {
    throw new HttpError(409, 'A credit or debit note can only be issued against an invoice that has been issued.');
  }
  const docType = str(body.docType);
  const errors = {};
  if (!['credit_note', 'debit_note'].includes(docType)) errors.docType = 'Choose credit note or debit note.';
  // the reason must be one of ZATCA's 5; details are optional
  const reasonCode = str(body.reasonCode);
  if (!NOTE_REASON_BY_CODE.has(reasonCode)) errors.reasonCode = 'Choose the reason for this note.';
  const reasonDetails = str(body.reasonDetails);
  if (reasonDetails.length > MAX_REASON_DETAILS) errors.reasonDetails = `At most ${MAX_REASON_DETAILS} characters.`;
  const reason = reasonText(reasonCode, reasonDetails);
  const internalText = str(body.internalNote);
  if (internalText.length > 1000) errors.internalNote = 'At most 1000 characters.';

  const { lines: rawLines, itemIds } = await resolveLines({ companyId: req.user.companyId, body, existing: original, errors });
  const correctionOf = await resolveCorrection(req, body.correctionOf, { docType, originalInvoiceId: original._id }, errors);
  if (Object.keys(errors).length) return validationFailed(res, errors);

  const company = await loadCompany(req);
  requireIssuable(company);

  const { standardRate } = await getVatSettings();
  const { lines, totals } = withFigures(rawLines, standardRate);
  // a note has the same type as the invoice it belongs to
  const invoiceType = original.invoiceType;
  const amountH = Math.round(totals.grandTotal * 100);

  let reserved = false;
  if (docType === 'credit_note') {
    if (amountH <= 0) return validationFailed(res, { lines: 'A credit note must be for more than 0.' });
    const grandH = Math.round(original.totals.grandTotal * 100);
    // Taken in one atomic step, so two credit notes issued together can never add up to more than the invoice.
    const r = await Invoice.updateOne(
      { _id: original._id, companyId: original.companyId, creditedHalalas: { $lte: grandH - amountH } },
      { $inc: { creditedHalalas: amountH } }
    );
    if (r.modifiedCount === 0) {
      const fresh = await Invoice.findById(original._id).select('creditedHalalas');
      const remaining = (grandH - (fresh?.creditedHalalas || 0)) / 100;
      await audit(req, 'note.refused_over_balance', original, `Credit note of ${amountH / 100} against a remaining balance of ${remaining}.`);
      throw new HttpError(409, {
        code: 'OVER_BALANCE',
        error: `This credit note (${(amountH / 100).toFixed(2)} SAR) is more than what is left to credit on ${original.number}: ${remaining.toFixed(2)} SAR.`,
        remaining,
      });
    }
    reserved = true;
  }

  const issuedAt = new Date();
  const uuid = crypto.randomUUID();
  let issued;
  try {
    const qr = qrFor(company, issuedAt, totals);
    const material = company.zatcaPhase === 2 ? await loadSigningMaterial(company._id) : null;
    issued = await withNextSequence(company._id, async (sequence) => {
      const number = formatNumber(docType, sequence);
      const seller = sellerSnapshot(company);
      const buyer = original.buyer.toObject();
      const sealed = material
        ? await sealPhase2(company._id, material, { number, uuid, issuedAt, docType, invoiceType, seller, buyer, lines, totals, reason, originalNumber: original.number })
        : null;
      return Invoice.create({
        companyId: company._id,
        createdBy: req.user._id,
        status: 'issued',
        docType,
        invoiceType,
        sequence,
        number,
        uuid,
        issuedAt,
        docDate: issuedAt,
        qr: sealed ? sealed.qr : qr,
        ...(sealed ? { zatca: sealed.zatca } : {}),
        standardRatePercent: standardRate,
        seller,
        buyer,
        customerId: original.customerId,
        itemIds,
        lines,
        totals,
        reference: str(body.reference).slice(0, MAX_REF),
        notes: str(body.notes).slice(0, MAX_NOTES),
        originalInvoiceId: original._id,
        originalNumber: original.number,
        ...(correctionOf ? { correctionOf } : {}),
        reason,
        reasonCode,
        reasonDetails,
        ...(internalText ? { internalNote: { text: internalText, authorId: req.user._id, authorEmail: req.user.email, at: new Date() } } : {}),
      });
    });
  } catch (err) {
    // the number was never used, so give the credit back
    if (reserved) await Invoice.updateOne({ _id: original._id }, { $inc: { creditedHalalas: -amountH } });
    throw err;
  }
  await audit(req, `${docType}.issued`, issued, `Against ${original.number}.`);
  if (issued.zatca) kick(issued.companyId);
  return res.status(201).json({ invoice: await detailOf(req, issued) });
}

// ---------- the document itself: PDF, QR, sharing

// issued, and (for Phase 2) allowed out by ZATCA's answer: see zatca/status.js
function requireIssued(doc) {
  const s = shareState(doc);
  if (!s.allowed) throw new HttpError(409, { code: s.reason, error: SHARE_REFUSAL[s.reason] });
}

async function pdfOf(req, doc) {
  const company = await Company.findById(doc.companyId).select('+logo');
  const plain = doc.toObject();
  delete plain.internalNote; // never on the PDF
  const z = plain.zatca;
  // Phase 2: the PDF shows the QR of ZATCA's cleared document and carries that document's XML (PDF/A-3); until it is cleared, our signed one
  if (z?.clearedQr) plain.qr = z.clearedQr;
  const xml = z ? z.clearedXml || z.xml : undefined;
  delete plain.zatca;
  return renderInvoicePdf(plain, { logo: company?.logo?.data ? { data: company.logo.data } : null, xml });
}

export async function invoicePdf(req, res) {
  const doc = await findOwn(req, req.params.id);
  requireIssued(doc);
  const pdf = await pdfOf(req, doc);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `${req.query.download ? 'attachment' : 'inline'}; filename="${doc.number}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  return res.send(pdf);
}

export async function invoiceQr(req, res) {
  const doc = await findOwn(req, req.params.id);
  requireIssued(doc);
  res.setHeader('Content-Type', 'image/png');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  return res.send(await qrPng(doc.zatca?.clearedQr || doc.qr, { size: 400 })); // a cleared document's QR comes from ZATCA's copy
}

async function ensureShareToken(doc) {
  if (doc.shareToken) return doc.shareToken;
  const token = crypto.randomBytes(32).toString('base64url');
  // only sets it if nobody else did at the same moment
  await Invoice.updateOne({ _id: doc._id, shareToken: { $exists: false } }, { $set: { shareToken: token, sharedAt: new Date() } });
  const fresh = await Invoice.findById(doc._id).select('shareToken');
  return fresh.shareToken;
}

export async function shareInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  requireIssued(doc);
  const token = await ensureShareToken(doc);
  await audit(req, 'invoice.shared', doc);
  return res.json({ shareUrl: shareUrl(req, token) });
}

export async function emailInvoice(req, res) {
  const doc = await findOwn(req, req.params.id);
  requireIssued(doc);
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const to = str(body.to).toLowerCase() || doc.buyer?.email || '';
  if (!isValidEmail(to)) return validationFailed(res, { to: 'Enter a valid email address.' });

  const token = await ensureShareToken(doc);
  const title = titleFor(doc.docType, doc.invoiceType);
  const company = doc.seller?.nameEn || doc.seller?.nameAr || '';
  const note = str(body.message).slice(0, 1000);
  const pdf = await pdfOf(req, doc);
  await sendEmail({
    to,
    subject: `${title.en} ${doc.number} from ${company} / ${title.ar} ${doc.number}`,
    text: `${note ? `${note}\n\n` : ''}Please find ${title.en} ${doc.number} attached.\nYou can also open it here: ${shareUrl(req, token)}\n\nمرفق ${title.ar} رقم ${doc.number}.`,
    attachments: [{ filename: `${doc.number}.pdf`, content: pdf, contentType: 'application/pdf' }],
  });
  await audit(req, 'invoice.emailed', doc, `To ${to}.`);
  return res.json({ ok: true, to });
}

// No sign-in: anyone with the (unguessable) link sees this one document, and nothing else.
export async function publicPdf(req, res) {
  const token = String(req.params.token || '');
  if (!/^[A-Za-z0-9_-]{32,64}$/.test(token)) return res.status(404).json({ error: 'Not found.' });
  const doc = await Invoice.findOne({ shareToken: token, status: 'issued' });
  if (!doc || !shareState(doc).allowed) return res.status(404).json({ error: 'Not found.' });
  const pdf = await pdfOf(null, doc);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `inline; filename="${doc.number}.pdf"`);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  return res.send(pdf);
}

// ---------- one customer's history

export async function customerInvoices(req, res) {
  const { id } = req.params;
  if (!isObjectId(id)) return res.status(404).json({ error: 'Customer not found.' });
  const docs = await Invoice.find({ ...scopeFor(req), customerId: id, status: 'issued' })
    .select(SUMMARY_FIELDS)
    .sort({ docDate: -1 })
    .limit(500)
    .lean();
  return res.json({ invoices: docs.map(summarize) });
}
