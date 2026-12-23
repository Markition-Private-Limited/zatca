import { Company } from '../models/Company.js';

// Blocks invoice creation until the company's VAT/address profile is complete.
export async function requireCompanyComplete(req, res, next) {
  const company = await Company.findById(req.user.companyId);
  if (!company || !company.isProfileComplete()) {
    return res.status(409).json({
      error: 'Company profile is incomplete. VAT number, CR number, legal names and address are required before invoices can be created.',
    });
  }
  req.company = company;
  next();
}
