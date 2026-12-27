import mongoose from 'mongoose';
import { CUSTOMER_ID_TYPES } from '../constants/vat.js';

const addressSchema = new mongoose.Schema(
  {
    buildingNumber: { type: String, trim: true, default: '' },
    streetName: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    city: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    additionalNumber: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

// A buyer a company invoices. Every record belongs to exactly one company, and every query
// in the controllers is filtered by it.
const customerSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    type: { type: String, enum: ['business', 'individual'], required: true },
    nameEn: { type: String, trim: true, default: '' },
    nameAr: { type: String, trim: true, default: '' },
    vatNumber: { type: String, trim: true, default: '' },
    // "other buyer ID": a commercial registration (CR) number, national ID, Iqama...
    idType: { type: String, enum: [...CUSTOMER_ID_TYPES, ''], default: '' },
    idNumber: { type: String, trim: true, default: '' },
    address: { type: addressSchema, default: () => ({}) },
    phone: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    // a deactivated customer stays in the records but can't be picked for new invoices
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

customerSchema.index({ companyId: 1, isActive: 1, createdAt: -1 });

export const Customer = mongoose.model('Customer', customerSchema);
