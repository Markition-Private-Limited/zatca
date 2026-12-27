import mongoose from 'mongoose';
import { ALL_VAT_CATEGORIES } from '../constants/vat.js';

// A product or service a company sells. It stores only its VAT category (and the reason, for zero-rated
// and exempt ones); the rate itself comes from the platform setting.
const itemSchema = new mongoose.Schema(
  {
    companyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: true, index: true },
    nameEn: { type: String, trim: true, default: '' },
    nameAr: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    category: { type: String, enum: ['Services', 'Goods'], default: 'Services' },
    code: { type: String, trim: true, required: true },
    unit: { type: String, trim: true, default: '' },
    unitPrice: { type: Number, required: true, min: 0 }, // SAR, excluding VAT
    vatCategory: { type: String, enum: ALL_VAT_CATEGORIES, required: true },
    exemptionReasonCode: { type: String, default: '' },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

// Unique inside one company only, so two companies can use the same code. "srv-1" and "SRV-1" count as the same.
itemSchema.index({ companyId: 1, code: 1 }, { unique: true, collation: { locale: 'en', strength: 2 } });
itemSchema.index({ companyId: 1, isActive: 1, createdAt: -1 });

export const Item = mongoose.model('Item', itemSchema);
