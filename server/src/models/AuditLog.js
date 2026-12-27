import mongoose from 'mongoose';

// A plain record of what was done to a document, and of what was refused. Append-only: nothing in
// the app edits or deletes these. (There is no screen for it in this phase.)
const auditLogSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    action: { type: String, required: true }, // e.g. invoice.issued, invoice.edit_refused
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', index: true },
    invoiceNumber: { type: String, default: '' },
    method: { type: String, default: '' },
    detail: { type: String, default: '' },
    ip: { type: String, default: '' },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

export async function audit(req, action, invoice, detail = '') {
  try {
    await AuditLog.create({
      companyId: req.user.companyId,
      userId: req.user._id,
      action,
      invoiceId: invoice?._id,
      invoiceNumber: invoice?.number || '',
      method: req.method,
      detail,
      ip: req.ip || '',
    });
  } catch (err) {
    // the log must never break the request it describes
    console.error('audit log failed', err.message);
  }
}
