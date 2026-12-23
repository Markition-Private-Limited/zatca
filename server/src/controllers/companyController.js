import { Company } from '../models/Company.js';
import { isValidVatNumber, isNonEmptyString } from '../utils/validators.js';

export async function getCompany(req, res) {
  const company = await Company.findById(req.user.companyId);
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  return res.json({ company: toPublicCompany(company) });
}

export async function updateCompany(req, res) {
  const { legalNameEn, legalNameAr, vatNumber, crNumber, address } = req.body || {};

  const company = await Company.findById(req.user.companyId);
  if (!company) return res.status(404).json({ error: 'Company not found.' });

  if (vatNumber !== undefined) {
    if (!isValidVatNumber(vatNumber)) {
      return res.status(400).json({
        error: 'VAT number must be exactly 15 digits and both start and end with the digit 3.',
      });
    }
    company.vatNumber = vatNumber;
  }

  if (legalNameEn !== undefined) {
    if (!isNonEmptyString(legalNameEn)) {
      return res.status(400).json({ error: 'Legal name (English) is required.' });
    }
    company.legalNameEn = legalNameEn.trim();
  }

  if (legalNameAr !== undefined) {
    if (!isNonEmptyString(legalNameAr)) {
      return res.status(400).json({ error: 'Legal name (Arabic) is required.' });
    }
    company.legalNameAr = legalNameAr.trim();
  }

  if (crNumber !== undefined) {
    if (!isNonEmptyString(crNumber)) {
      return res.status(400).json({ error: 'CR number is required.' });
    }
    company.crNumber = crNumber.trim();
  }

  if (address !== undefined) {
    const required = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode', 'additionalNumber'];
    for (const field of required) {
      if (address[field] !== undefined && !isNonEmptyString(address[field])) {
        return res.status(400).json({ error: `Address field "${field}" cannot be empty.` });
      }
    }
    company.address = { ...company.address.toObject(), ...address };
  }

  await company.save();
  return res.json({ company: toPublicCompany(company) });
}

function toPublicCompany(company) {
  return {
    id: company._id,
    legalNameEn: company.legalNameEn,
    legalNameAr: company.legalNameAr,
    vatNumber: company.vatNumber,
    crNumber: company.crNumber,
    address: company.address,
    trialEndsAt: company.trialEndsAt,
    isTrialActive: company.isTrialActive(),
    isProfileComplete: company.isProfileComplete(),
  };
}
