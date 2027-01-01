import { Company } from '../models/Company.js';
import { isValidVatNumber, isNonEmptyString, addressProblems } from '../utils/validators.js';
import { crnProblem } from '../constants/vat.js';
import { validationFailed } from '../utils/http.js';
import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { AuditLog } from '../models/AuditLog.js';

export async function getCompany(req, res) {
  const company = await Company.findById(req.user.companyId);
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  return res.json({ company: toPublicCompany(company) });
}

export async function updateCompany(req, res) {
  const { legalNameEn, legalNameAr, vatNumber, crNumber, address, confirmVatChange } = req.body || {};

  const company = await Company.findById(req.user.companyId);
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  let endsConnection = false;

  if (vatNumber !== undefined) {
    if (!isValidVatNumber(vatNumber)) {
      return res.status(400).json({
        error: 'VAT number must be exactly 15 digits and both start and end with the digit 3.',
      });
    }
    if (vatNumber !== company.vatNumber && company.zatcaPhase === 2) {
      // The certificate ZATCA issued belongs to the old VAT number. Changing it ends the connection, so the owner must say yes.
      if (confirmVatChange !== true) {
        return res.status(409).json({
          code: 'VAT_CHANGE_DISCONNECTS_ZATCA',
          error: 'Changing the VAT number disconnects this company from ZATCA. You will need to set up ZATCA again before new documents can be sent. Documents already waiting stay waiting until then.',
        });
      }
      endsConnection = true; // done below, only once everything else in the request has passed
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
    const crBad = crnProblem(crNumber);
    if (crBad) return validationFailed(res, { crNumber: crBad });
    company.crNumber = crNumber.trim();
  }

  if (address !== undefined) {
    const required = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode']; // the additional number may be empty
    for (const field of required) {
      if (address[field] !== undefined && !isNonEmptyString(address[field])) {
        return res.status(400).json({ error: `Address field "${field}" cannot be empty.` });
      }
    }
    const merged = { ...company.address.toObject(), ...address };
    const bad = addressProblems(merged);
    if (Object.keys(bad).length) return validationFailed(res, Object.fromEntries(Object.entries(bad).map(([k, v]) => [`address.${k}`, v])));
    company.address = merged;
  }

  if (endsConnection) {
    await ZatcaOnboarding.deleteOne({ companyId: company._id });
    company.zatcaPhase = 1;
    company.zatcaConnectedAt = undefined;
    company.zatcaSetupStarted = false;
    await AuditLog.create({ companyId: company._id, userId: req.user._id, action: 'zatca.disconnected_vat_change', method: req.method, detail: 'The VAT number was changed, so the ZATCA connection was ended.', ip: req.ip || '' }).catch(() => {});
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
    // existing details that break the Saudi address rules (shown on the settings screen; they block the next invoice)
    addressProblems: company.addressRuleProblems(),
    hasLogo: Boolean(company.logoUpdatedAt),
    logoUpdatedAt: company.logoUpdatedAt || null,
  };
}

// ---------- logo: PNG or JPG under 2 MB, shown on the PDFs
const MAX_LOGO_BYTES = 2 * 1024 * 1024;
const isPng = (b) => b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
const isJpg = (b) => b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;

export async function uploadLogo(req, res) {
  const buf = req.body;
  if (!Buffer.isBuffer(buf) || buf.length === 0) {
    return res.status(400).json({ error: 'Choose a PNG or JPG image.' });
  }
  if (buf.length >= MAX_LOGO_BYTES) {
    return res.status(413).json({ error: 'The logo must be smaller than 2 MB.' });
  }
  // the file's own first bytes decide what it is, not what the browser says it is
  const contentType = isPng(buf) ? 'image/png' : isJpg(buf) ? 'image/jpeg' : null;
  if (!contentType) return res.status(400).json({ error: 'The logo must be a PNG or JPG image.' });

  const logoUpdatedAt = new Date();
  await Company.updateOne({ _id: req.user.companyId }, { $set: { logo: { data: buf, contentType }, logoUpdatedAt } });
  return res.json({ hasLogo: true, logoUpdatedAt });
}

export async function getLogo(req, res) {
  const company = await Company.findById(req.user.companyId).select('+logo');
  if (!company?.logo?.data) return res.status(404).json({ error: 'No logo.' });
  res.setHeader('Content-Type', company.logo.contentType);
  res.setHeader('Cache-Control', 'private, no-cache');
  return res.send(company.logo.data);
}

export async function deleteLogo(req, res) {
  await Company.updateOne({ _id: req.user.companyId }, { $unset: { logo: '', logoUpdatedAt: '' } });
  return res.json({ hasLogo: false });
}
