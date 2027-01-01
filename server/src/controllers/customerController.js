import { Customer } from '../models/Customer.js';
import { Invoice } from '../models/Invoice.js';
import { CUSTOMER_ID_TYPES, crnProblem } from '../constants/vat.js';
import { isValidVatNumber, isValidEmail, addressProblems } from '../utils/validators.js';
import { str, isObjectId, escapeRegex, validationFailed } from '../utils/http.js';

// Every query below carries the signed-in user's companyId, taken from the server-side user record
// (never from the request), so a company can only ever reach its own customers.

const ADDRESS_FIELDS = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode', 'additionalNumber'];

const toJson = (c, inUse = false) => ({
  id: String(c._id),
  type: c.type,
  nameEn: c.nameEn,
  nameAr: c.nameAr,
  vatNumber: c.vatNumber,
  idType: c.idType,
  idNumber: c.idNumber,
  ...Object.fromEntries(ADDRESS_FIELDS.map((f) => [f, c.address?.[f] || ''])),
  phone: c.phone,
  email: c.email,
  // saved details that break the address rules: flagged on screen, and they block the next standard invoice
  addressProblems: addressProblems(c.address?.toObject ? c.address.toObject() : c.address, { requireAll: c.type === 'business', requireAdditional: c.type === 'business' }),
  isActive: c.isActive,
  inUse, // already used on an invoice: it can then only be deactivated, never deleted
  createdAt: c.createdAt,
  updatedAt: c.updatedAt,
});

// What an invoice's customer picker needs (the name, tax and address details an invoice shows) and nothing more,
// so a cashier never receives a customer's email or phone. Cashiers use this one.
const toPickJson = (c) => ({
  id: String(c._id),
  type: c.type,
  nameEn: c.nameEn,
  nameAr: c.nameAr,
  vatNumber: c.vatNumber,
  idType: c.idType,
  idNumber: c.idNumber,
  ...Object.fromEntries(ADDRESS_FIELDS.map((f) => [f, c.address?.[f] || ''])),
});

// Reads the allowed fields from a request body and checks them. Returns { data, fields }:
// `fields` holds one message per field that is wrong, shown beside that field on the screen.
function readCustomer(body = {}) {
  const f = {};
  const type = str(body.type);
  const data = {
    type,
    nameEn: str(body.nameEn),
    nameAr: str(body.nameAr),
    vatNumber: str(body.vatNumber),
    idType: str(body.idType),
    idNumber: str(body.idNumber),
    phone: str(body.phone),
    email: str(body.email).toLowerCase(),
    address: Object.fromEntries(ADDRESS_FIELDS.map((k) => [k, str(body[k])])),
  };
  const business = type === 'business';

  if (!['business', 'individual'].includes(type)) f.type = 'Choose business or individual.';

  if (!data.nameEn && !data.nameAr) {
    f.nameEn = 'Enter a name in English or Arabic.';
  }
  for (const k of ['nameEn', 'nameAr']) if (data[k].length > 200) f[k] = 'This is too long.';

  // a VAT number, whenever one is entered, must be valid - for any kind of customer
  if (data.vatNumber) {
    if (!isValidVatNumber(data.vatNumber)) f.vatNumber = 'VAT number must be exactly 15 digits, starting and ending with 3.';
  } else if (business) {
    f.vatNumber = 'A business customer needs a VAT number.';
  }

  if (data.idType && !CUSTOMER_ID_TYPES.includes(data.idType)) f.idType = 'Choose a valid ID type.';
  if (data.idNumber.length > 50) f.idNumber = 'This is too long.';
  if (data.idType === 'CRN' && data.idNumber && crnProblem(data.idNumber)) f.idNumber = crnProblem(data.idNumber);

  // the national address is required in full for a business and optional for an individual
  const labels = { buildingNumber: 'building number', streetName: 'street', district: 'district', city: 'city', postalCode: 'postal code', additionalNumber: 'additional number' };
  for (const k of ADDRESS_FIELDS) {
    if (!data.address[k]) {
      if (business && k !== 'additionalNumber') f[k] = `Enter the ${labels[k]}.`; // the additional number is optional
    } else if (data.address[k].length > 100) {
      f[k] = 'This is too long.';
    }
  }
  const digits = { buildingNumber: [4, 'Building number must be 4 digits.'], postalCode: [5, 'Postal code must be 5 digits.'], additionalNumber: [4, 'Additional number must be 4 digits.'] };
  for (const [k, [n, message]] of Object.entries(digits)) {
    if (data.address[k] && !f[k] && !new RegExp(`^\\d{${n}}$`).test(data.address[k])) f[k] = message;
  }

  if (data.phone.length > 30) f.phone = 'This is too long.';
  if (data.email && (!isValidEmail(data.email) || data.email.length > 200)) f.email = 'Enter a valid email address.';

  return { data, fields: f };
}

async function findOwn(req) {
  if (!isObjectId(req.params.id)) return null;
  return Customer.findOne({ _id: req.params.id, companyId: req.user.companyId });
}

const isUsed = (companyId, customerId) => Invoice.exists({ companyId, customerId }).then(Boolean);

const notFound = (res) => res.status(404).json({ error: 'Customer not found.' });

export async function listCustomers(req, res) {
  const filter = { companyId: req.user.companyId };
  const status = str(req.query.status);
  if (status === 'active') filter.isActive = true;
  if (status === 'inactive') filter.isActive = false;
  const type = str(req.query.type);
  if (['business', 'individual'].includes(type)) filter.type = type;

  const q = str(req.query.q);
  if (q) {
    const re = new RegExp(escapeRegex(q.slice(0, 100)), 'i');
    filter.$or = ['nameEn', 'nameAr', 'vatNumber', 'idNumber', 'email', 'phone', 'address.city'].map((k) => ({ [k]: re }));
  }

  const [customers, used] = await Promise.all([
    Customer.find(filter).sort({ nameEn: 1, nameAr: 1, _id: 1 }).limit(5000),
    Invoice.distinct('customerId', { companyId: req.user.companyId }),
  ]);
  const usedIds = new Set(used.map(String));
  res.json({ customers: customers.map((c) => toJson(c, usedIds.has(String(c._id)))) });
}

// Active customers only, for choosing one on a new invoice (open to anyone who can create invoices, cashiers included).
export async function pickCustomers(req, res) {
  const filter = { companyId: req.user.companyId, isActive: true };
  const type = str(req.query.type);
  if (['business', 'individual'].includes(type)) filter.type = type;
  const q = str(req.query.q);
  if (q) {
    const re = new RegExp(escapeRegex(q.slice(0, 100)), 'i');
    filter.$or = ['nameEn', 'nameAr', 'vatNumber', 'idNumber'].map((k) => ({ [k]: re }));
  }
  const customers = await Customer.find(filter).sort({ nameEn: 1, nameAr: 1, _id: 1 }).limit(100);
  res.json({ customers: customers.map(toPickJson) });
}

export async function getCustomer(req, res) {
  const customer = await findOwn(req);
  if (!customer) return notFound(res);
  res.json({ customer: toJson(customer, await isUsed(req.user.companyId, customer._id)) });
}

export async function createCustomer(req, res) {
  const { data, fields } = readCustomer(req.body);
  if (Object.keys(fields).length) return validationFailed(res, fields);

  const customer = await Customer.create({ ...data, companyId: req.user.companyId });
  res.status(201).json({ customer: toJson(customer) });
}

export async function updateCustomer(req, res) {
  const customer = await findOwn(req);
  if (!customer) return notFound(res);

  const { data, fields } = readCustomer(req.body);
  if (Object.keys(fields).length) return validationFailed(res, fields);

  customer.set(data); // isActive and companyId are never taken from the body
  await customer.save();
  res.json({ customer: toJson(customer, await isUsed(req.user.companyId, customer._id)) });
}

async function setActive(req, res, isActive) {
  const customer = await Customer.findOneAndUpdate(
    isObjectId(req.params.id) ? { _id: req.params.id, companyId: req.user.companyId } : { _id: null },
    { isActive },
    { new: true }
  );
  if (!customer) return notFound(res);
  res.json({ customer: toJson(customer, await isUsed(req.user.companyId, customer._id)) });
}
export const deactivateCustomer = (req, res) => setActive(req, res, false);
export const reactivateCustomer = (req, res) => setActive(req, res, true);

export async function deleteCustomer(req, res) {
  const customer = await findOwn(req);
  if (!customer) return notFound(res);

  if (await isUsed(req.user.companyId, customer._id)) {
    return res.status(409).json({ error: 'This customer is already used on an invoice, so it can only be deactivated.' });
  }
  await Customer.deleteOne({ _id: customer._id, companyId: req.user.companyId });
  res.json({ ok: true });
}
