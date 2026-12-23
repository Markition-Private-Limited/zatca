import { Invoice } from '../models/Invoice.js';
import { ROLES } from '../constants/roles.js';

export async function createInvoice(req, res) {
  // req.company is attached by requireCompanyComplete and is guaranteed complete here.
  const invoice = await Invoice.create({
    companyId: req.user.companyId,
    createdBy: req.user._id,
    reference: req.body?.reference || '',
  });
  return res.status(201).json({ invoice });
}

export async function getInvoice(req, res) {
  const invoice = await Invoice.findOne({ _id: req.params.id, companyId: req.user.companyId });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found.' });

  if (req.user.role === ROLES.CASHIER && !invoice.createdBy.equals(req.user._id)) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  return res.json({ invoice });
}

export async function listInvoices(req, res) {
  const filter = { companyId: req.user.companyId };
  // Cashiers only ever see their own invoices; every other role sees all of the company's.
  if (req.user.role === ROLES.CASHIER) {
    filter.createdBy = req.user._id;
  }
  const invoices = await Invoice.find(filter).sort({ createdAt: -1 });
  return res.json({ invoices });
}
