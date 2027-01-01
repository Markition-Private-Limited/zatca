import mongoose from 'mongoose';

// In-app messages for a person (the bell). `key` makes a reminder once-only: the same person never gets the same key twice.
const schema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, required: true }, // e.g. zatca.certificate
    key: { type: String, required: true },
    level: { type: String, enum: ['info', 'warning', 'danger'], default: 'info' },
    titleEn: { type: String, required: true },
    titleAr: { type: String, default: '' },
    bodyEn: { type: String, default: '' },
    bodyAr: { type: String, default: '' },
    link: { type: String, default: '' },
    readAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
schema.index({ userId: 1, key: 1 }, { unique: true });
schema.index({ userId: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', schema);

// Emails waiting to go out. Nothing is sent from here until email is switched on (EMAIL_ENABLED=true): they just wait.
const outboxSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    to: { type: String, required: true },
    subject: { type: String, required: true },
    text: { type: String, required: true },
    key: { type: String, required: true },
    status: { type: String, enum: ['queued', 'sent', 'failed'], default: 'queued' },
    attempts: { type: Number, default: 0 },
    sentAt: { type: Date },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
outboxSchema.index({ userId: 1, key: 1 }, { unique: true });
outboxSchema.index({ status: 1, createdAt: 1 });

export const EmailOutbox = mongoose.model('EmailOutbox', outboxSchema);
