import mongoose from 'mongoose';
import { ALL_VAT_CATEGORIES, CUSTOMER_ID_TYPES } from '../constants/vat.js';

const addressSchema = new mongoose.Schema(
  {
    buildingNumber: { type: String, default: '' },
    streetName: { type: String, default: '' },
    district: { type: String, default: '' },
    city: { type: String, default: '' },
    postalCode: { type: String, default: '' },
    additionalNumber: { type: String, default: '' },
    country: { type: String, default: 'SA' },
  },
  { _id: false }
);

// A full copy of a seller or buyer, taken when the document is issued. Editing the company or the customer
// later never touches it.
const partySchema = new mongoose.Schema(
  {
    nameEn: { type: String, default: '' },
    nameAr: { type: String, default: '' },
    vatNumber: { type: String, default: '' },
    crNumber: { type: String, default: '' },
    idType: { type: String, enum: [...CUSTOMER_ID_TYPES, ''], default: '' },
    idNumber: { type: String, default: '' },
    address: { type: addressSchema, default: () => ({}) },
    phone: { type: String, default: '' },
    email: { type: String, default: '' },
  },
  { _id: false }
);

const lineSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item' },
    nameEn: { type: String, default: '' },
    nameAr: { type: String, default: '' },
    unit: { type: String, default: '' },
    quantity: { type: Number, required: true },
    unitPrice: { type: Number, required: true }, // SAR, excluding VAT
    discount: { type: Number, default: 0 }, // SAR, for the whole line
    vatCategory: { type: String, enum: ALL_VAT_CATEGORIES, required: true },
    exemptionReasonCode: { type: String, default: '' },
    exemptionReasonEn: { type: String, default: '' },
    exemptionReasonAr: { type: String, default: '' },
    // worked out by the server (utils/money.js)
    grossAmount: { type: Number, default: 0 },
    taxableAmount: { type: Number, default: 0 },
    vatRate: { type: Number, default: 0 },
    vatAmount: { type: Number, default: 0 },
    lineTotal: { type: Number, default: 0 },
  },
  { _id: false }
);

const categoryTotalsSchema = new mongoose.Schema(
  { taxable: { type: Number, default: 0 }, vat: { type: Number, default: 0 }, ratePercent: { type: Number, default: 0 } },
  { _id: false }
);

const totalsSchema = new mongoose.Schema(
  {
    grossTotal: { type: Number, default: 0 },
    totalDiscount: { type: Number, default: 0 },
    subtotal: { type: Number, default: 0 },
    totalVat: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 },
    byCategory: {
      standard: { type: categoryTotalsSchema, default: () => ({}) },
      zero_rated: { type: categoryTotalsSchema, default: () => ({}) },
      exempt: { type: categoryTotalsSchema, default: () => ({}) },
    },
  },
  { _id: false }
);

// Phase 1 only: a document is a Draft or Issued. (Cleared, Reported, Pending and Rejected belong to Phase 2.)
export const ZATCA_STATUSES = Object.freeze(['pending_submission', 'pending', 'cleared', 'reported', 'rejected']);
// ZATCA's message, kept in plain English and Arabic next to its original words
const zatcaMessageSchema = new mongoose.Schema(
  { type: String, code: String, category: String, original: String, id: String, en: String, ar: String, fieldEn: String, fieldAr: String, who: String },
  { _id: false }
);
export const INVOICE_STATUSES = Object.freeze(['draft', 'issued']);
export const DOC_TYPES = Object.freeze(['invoice', 'credit_note', 'debit_note']);
export const INVOICE_TYPES = Object.freeze(['standard', 'simplified']);

const invoiceSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: { type: String, enum: INVOICE_STATUSES, default: 'draft' },
    docType: { type: String, enum: DOC_TYPES, default: 'invoice' },
    invoiceType: { type: String, enum: INVOICE_TYPES, required: true },

    // set once, when issued
    sequence: { type: Number }, // one run of numbers per company, shared by invoices and notes
    number: { type: String },
    uuid: { type: String },
    issuedAt: { type: Date },
    // the date a document sorts and filters by: when it was created (draft) or issued
    docDate: { type: Date, default: Date.now },
    qr: { type: String }, // the Phase 1 TLV, Base64
    standardRatePercent: { type: Number },

    reference: { type: String, default: '' },
    notes: { type: String, default: '' },

    seller: { type: partySchema },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', index: true },
    buyer: { type: partySchema, default: () => ({}) },
    itemIds: { type: [mongoose.Schema.Types.ObjectId], index: true, default: [] },
    lines: { type: [lineSchema], default: [] },
    totals: { type: totalsSchema, default: () => ({}) },

    // credit and debit notes
    originalInvoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', index: true },
    originalNumber: { type: String, default: '' },
    // one of ZATCA's 5 reasons (see constants/noteReasons.js) plus optional details; `reason` is the text that goes into the XML.
    // Notes issued before the dropdown existed have free text in `reason` and no reasonCode.
    reason: { type: String, default: '' },
    reasonCode: { type: String, default: '' },
    reasonDetails: { type: String, default: '' },
    // for people in the workspace only. It is never in the PDF, the XML, share links, emails or exports, and it is set once, when the note is issued.
    internalNote: {
      type: new mongoose.Schema({ text: String, authorId: mongoose.Schema.Types.ObjectId, authorEmail: String, at: Date }, { _id: false }),
      default: undefined,
    },
    // on an issued invoice: how much of it earlier credit notes have already taken back, in halalas
    creditedHalalas: { type: Number, default: 0 },

    // a corrected new document made from a rejected one (the rejected one stays as it is)
    correctionOf: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice' },
    shareToken: { type: String },
    sharedAt: { type: Date },

    // Phase 2 only: the signed XML and its place in the company's unbroken chain (see zatca/issue.js)
    zatca: {
      type: new mongoose.Schema(
        {
          icv: { type: Number }, // counter value: 1, 2, 3 ... with no gaps
          hash: { type: String }, // this document's hash
          previousHash: { type: String }, // the hash of the document before it
          xml: { type: String }, // the signed XML
          // pending (waiting for ZATCA, or being retried) | cleared | reported | rejected.
          // "pending_submission" is what documents signed before sending existed carry; it means "pending".
          status: { type: String, enum: ZATCA_STATUSES },
          channel: { type: String, enum: ['clearance', 'reporting'] }, // standard: clearance (or reporting if ZATCA has clearance off); simplified: reporting
          signedAt: { type: Date },
          attempts: { type: Number, default: 0 },
          nextAttemptAt: { type: Date },
          lastAttemptAt: { type: Date },
          lockedUntil: { type: Date }, // one sender at a time per document
          submittedAt: { type: Date }, // when ZATCA accepted it
          clearedXml: { type: String }, // ZATCA's cleared document, exactly as returned
          clearedQr: { type: String }, // the QR code inside the cleared document
          clearedCopyMissing: { type: Boolean }, // ZATCA said "already submitted" and did not send the cleared copy back
          duplicateAccepted: { type: Boolean }, // accepted because ZATCA said it already had it
          warnings: { type: [zatcaMessageSchema], default: undefined },
          errors: { type: [zatcaMessageSchema], default: undefined },
          overdueAlertedAt: { type: Date }, // the 12-hour alert was raised
        },
        { _id: false, suppressReservedKeysWarning: true }
      ),
      default: undefined,
    },
  },
  { timestamps: true }
);

// No gaps and no duplicates: the database itself refuses a second document with the same number in one company.
invoiceSchema.index({ companyId: 1, sequence: 1 }, { unique: true, partialFilterExpression: { sequence: { $type: 'number' } } });
invoiceSchema.index({ companyId: 1, 'zatca.icv': 1 }, { unique: true, partialFilterExpression: { 'zatca.icv': { $type: 'number' } } });
invoiceSchema.index({ companyId: 1, docDate: -1 });
invoiceSchema.index({ companyId: 1, status: 1, docDate: -1 });
invoiceSchema.index({ 'zatca.status': 1, 'zatca.nextAttemptAt': 1 }); // the sender looks for what is waiting
invoiceSchema.index({ companyId: 1, 'zatca.status': 1, docDate: -1 });
invoiceSchema.index({ companyId: 1, createdBy: 1, docDate: -1 });
invoiceSchema.index({ shareToken: 1 }, { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } });

// Once issued, a document is locked. The only things that may still change on it are bookkeeping:
// the share link, and how much of it has been credited. Anything else is refused here, whatever code asks.
export const ISSUED_MUTABLE = ['shareToken', 'sharedAt', 'creditedHalalas', 'updatedAt'];

invoiceSchema.pre('save', function lockIssued(next) {
  if (this.isNew) return next();
  // Issuing is done with one atomic update (see invoiceController), never with save(), so a status change
  // through save() is always wrong: either it re-opens an issued document or it skips the numbering.
  if (this.isModified('status')) return next(new Error('An issued document cannot be changed.'));
  if (this.status === 'issued' && this.modifiedPaths().some((p) => !ISSUED_MUTABLE.includes(p.split('.')[0]))) {
    return next(new Error('An issued document cannot be changed.'));
  }
  return next();
});

export const Invoice = mongoose.model('Invoice', invoiceSchema);
