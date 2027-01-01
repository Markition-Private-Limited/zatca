import mongoose from 'mongoose';
import { addressProblems } from '../utils/validators.js';

const addressSchema = new mongoose.Schema(
  {
    buildingNumber: { type: String, trim: true, default: '' },
    streetName: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    additionalNumber: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'SA' },
  },
  { _id: false }
);

function isCompleteAddress(address) {
  if (!address) return false;
  const required = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode']; // the additional number is optional
  return required.every((field) => Boolean(address[field] && address[field].trim().length > 0));
}

const companySchema = new mongoose.Schema(
  {
    // true only for the development test company (see dev/devMode.js); never set for a real sign-up
    isTestCompany: { type: Boolean, default: false },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    legalNameEn: { type: String, trim: true, default: '' },
    legalNameAr: { type: String, trim: true, default: '' },
    vatNumber: { type: String, trim: true, default: '' },
    crNumber: { type: String, trim: true, default: '' },
    industry: { type: String, trim: true, maxlength: 100, default: '' }, // the real line of business, asked in the ZATCA setup and written into the certificate request
    address: { type: addressSchema, default: () => ({}) },
    // the logo shown on PDFs: PNG or JPG under 2 MB, kept in the database (not loaded unless asked for)
    logo: { type: { data: Buffer, contentType: String }, select: false },
    logoUpdatedAt: { type: Date },
    // 1 = Phase 1 (generation), 2 = Phase 2 (signed, integrated). Only the ZATCA wizard, when it finishes, sets 2.
    zatcaPhase: { type: Number, enum: [1, 2], default: 1 },
    zatcaConnectedAt: { type: Date },
    // true once the owner has started the Phase 2 setup (used for the reminder banner)
    zatcaSetupStarted: { type: Boolean, default: false },
    trialStartedAt: { type: Date, default: Date.now },
    trialEndsAt: { type: Date, required: true },
  },
  { timestamps: true }
);

companySchema.methods.isProfileComplete = function isProfileComplete() {
  return Boolean(
    this.legalNameEn &&
      this.legalNameAr &&
      this.vatNumber &&
      this.crNumber &&
      isCompleteAddress(this.address) &&
      Object.keys(this.addressProblems()).length === 0
  );
};

// what is wrong with the seller address (Saudi rules: 4-digit building number, 5-digit postal code, 4-digit additional number)
companySchema.methods.addressProblems = function sellerAddressProblems() {
  return addressProblems(this.address?.toObject ? this.address.toObject() : this.address, { requireAll: true });
};

// only the parts that were entered and break the rules (an empty form breaks nothing)
companySchema.methods.addressRuleProblems = function sellerAddressRuleProblems() {
  return addressProblems(this.address?.toObject ? this.address.toObject() : this.address, { requireAll: false });
};

companySchema.methods.isTrialActive = function isTrialActive() {
  return this.trialEndsAt && this.trialEndsAt.getTime() > Date.now();
};

export const Company = mongoose.model('Company', companySchema);
