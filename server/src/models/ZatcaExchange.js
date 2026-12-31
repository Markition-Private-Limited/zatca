import mongoose from 'mongoose';

// One call to ZATCA about one document: when it left, when the answer came, what ZATCA said.
// This is the "ZATCA activity" list the owner sees on each document. It never holds a key, a secret, a
// certificate, the OTP or the document itself, only the document's hash and ZATCA's messages.
const messageSchema = new mongoose.Schema(
  {
    type: String, // ERROR | WARNING | INFO
    code: String,
    category: String,
    original: String, // ZATCA's own words
    id: String,
    en: String, // plain English
    ar: String, // plain Arabic
    fieldEn: String, // what to fix
    fieldAr: String,
    who: String, // you | support | info
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    number: { type: String, default: '' },
    attempt: { type: Number, default: 1 },
    channel: { type: String, enum: ['clearance', 'reporting'], required: true },
    invoiceHash: { type: String, default: '' },
    requestAt: { type: Date, required: true },
    responseAt: { type: Date },
    httpStatus: { type: Number, default: 0 }, // 0 = no answer (network error, timeout)
    // accepted | duplicate | rejected | retry | credentials | use_reporting | simulated_down
    result: { type: String, required: true },
    note: { type: String, default: '' },
    messages: { type: [messageSchema], default: [] },
  },
  { timestamps: false }
);
schema.index({ invoiceId: 1, requestAt: 1 });

export const ZatcaExchange = mongoose.model('ZatcaExchange', schema);
