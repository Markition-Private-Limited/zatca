import mongoose from 'mongoose';

// Minimal stub: full invoicing fields belong to a later module.
// Exists here only so this module's role/company-gating rules are testable end-to-end.
const invoiceSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reference: { type: String, default: '' },
  },
  { timestamps: true }
);

export const Invoice = mongoose.model('Invoice', invoiceSchema);
