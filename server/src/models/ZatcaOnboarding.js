import mongoose from 'mongoose';

// One company's ZATCA connection: where the wizard has got to, and the keys and certificates it produced.
// Secrets (the private key, and the secrets ZATCA issues with the certificates) are stored encrypted, never selected
// by default, and are never put into an API answer. The one-time code (OTP) is never stored at all.
export const ONBOARDING_STATUS = Object.freeze([
  'awaiting_otp', // step 1: waiting for the code from ZATCA's portal
  'compliance_certificate_received', // step 2 done
  'tests_passed', // step 3 done
  'connected', // step 4 done: production certificate held, company in Phase 2
  'failed', // a step failed in a way that needs a new start (new code)
]);

const testSchema = new mongoose.Schema(
  {
    key: { type: String, required: true }, // e.g. standard_invoice
    docType: { type: String, required: true },
    invoiceType: { type: String, required: true },
    status: { type: String, enum: ['pending', 'passed', 'failed'], default: 'pending' },
    message: { type: String, default: '' }, // ZATCA's reason when it failed
  },
  { _id: false }
);

const schema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, unique: true },
    environment: { type: String, default: 'sandbox' },
    status: { type: String, enum: ONBOARDING_STATUS, default: 'awaiting_otp' },
    startedAt: { type: Date, default: Date.now },
    connectedAt: { type: Date },

    privateKeyEncrypted: { type: String, select: false },
    publicKeyPem: { type: String },
    csrPem: { type: String },

    complianceCertificate: { type: String }, // a certificate is public
    complianceSecretEncrypted: { type: String, select: false },
    complianceRequestId: { type: String },

    productionCertificate: { type: String },
    productionSecretEncrypted: { type: String, select: false },
    productionRequestId: { type: String },

    tests: { type: [testSchema], default: [] },

    // Renewal of the certificate. The new key and certificate are kept off to the side until ZATCA has issued the new
    // certificate and it is checked; only then does everything switch at once, so the company signs with the current
    // certificate right up to that moment. (lockedAt stops two renewals running together.)
    renewal: {
      type: {
        lockedAt: { type: Date },
        lastRenewedAt: { type: Date },
        lastError: { type: { step: String, code: String, message: String, at: Date }, default: undefined, _id: false },
      },
      default: undefined,
      _id: false,
    },
    lastError: { type: { step: Number, code: String, message: String, at: Date }, default: undefined, _id: false },
  },
  { timestamps: true }
);

export const ZatcaOnboarding = mongoose.model('ZatcaOnboarding', schema);
