import { Customer } from '../models/Customer.js';
import { Item } from '../models/Item.js';
import { ALL_VAT_CATEGORIES, CUSTOMER_ID_TYPES, VAT_CATEGORIES, crnProblem } from '../constants/vat.js';
import { computeDocument, REASON_BY_CODE } from './money.js';
import { isValidEmail, isValidVatNumber } from './validators.js';
import { isObjectId, str } from './http.js';

// Turns what a client sent into a clean, checked set of invoice fields, or a map of field errors.
// Field errors use dotted keys ("lines.0.quantity", "buyer.address.streetName") so the screen can
// show each one beside its field.

export const MAX_LINES = 200;
const FULL_ADDRESS = [
  ['buildingNumber', /^\d{4}$/, 'Building number must be 4 digits.'],
  ['streetName', null, 'Enter the street.'],
  ['district', null, 'Enter the district.'],
  ['city', null, 'Enter the city.'],
  ['postalCode', /^\d{5}$/, 'Postal code must be 5 digits.'],
  ['additionalNumber', /^\d{4}$/, 'Additional number must be 4 digits.', 'optional'],
];

const num = (v) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
const decimals = (n) => (String(n).split('.')[1] || '').length;

const cleanAddress = (a = {}) => ({
  buildingNumber: str(a.buildingNumber),
  streetName: str(a.streetName),
  district: str(a.district),
  city: str(a.city),
  postalCode: str(a.postalCode),
  additionalNumber: str(a.additionalNumber),
  country: 'SA',
});

function partyFromCustomer(c) {
  return {
    nameEn: c.nameEn || '',
    nameAr: c.nameAr || '',
    vatNumber: c.vatNumber || '',
    crNumber: c.idType === 'CRN' ? c.idNumber || '' : '',
    idType: c.idType || '',
    idNumber: c.idNumber || '',
    address: cleanAddress(c.address?.toObject ? c.address.toObject() : c.address),
    phone: c.phone || '',
    email: c.email || '',
  };
}

function partyFromBody(b = {}) {
  const idType = str(b.idType);
  return {
    nameEn: str(b.nameEn).slice(0, 200),
    nameAr: str(b.nameAr).slice(0, 200),
    vatNumber: str(b.vatNumber),
    crNumber: '',
    idType: CUSTOMER_ID_TYPES.includes(idType) ? idType : '',
    idNumber: str(b.idNumber).slice(0, 50),
    address: cleanAddress(b.address),
    phone: str(b.phone).slice(0, 40),
    email: str(b.email).toLowerCase().slice(0, 200),
  };
}

// The buyer rules: a standard (B2B) invoice needs name, VAT number and a full national address;
// a simplified (B2C) invoice needs nothing, but whatever is entered must still be valid.
export function checkBuyer(buyer, invoiceType, errors) {
  const hasName = Boolean(buyer.nameEn || buyer.nameAr);
  if (invoiceType === 'standard') {
    if (!hasName) errors['buyer.nameEn'] = 'Enter the buyer’s name.';
    if (!buyer.vatNumber) errors['buyer.vatNumber'] = 'A standard tax invoice needs the buyer’s VAT number.';
    for (const [field, pattern, message, optional] of FULL_ADDRESS) {
      const value = buyer.address[field];
      if (!value && optional) continue;
      if (!value) errors[`buyer.address.${field}`] = message.startsWith('Enter') ? message : `Enter the ${field.replace(/([A-Z])/g, ' $1').toLowerCase()}.`;
      else if (pattern && !pattern.test(value)) errors[`buyer.address.${field}`] = message;
    }
  }
  if (buyer.vatNumber && !isValidVatNumber(buyer.vatNumber)) {
    errors['buyer.vatNumber'] = 'VAT number must be exactly 15 digits, starting and ending with 3.';
  }
  if (buyer.idType === 'CRN' && buyer.idNumber && crnProblem(buyer.idNumber)) errors['buyer.idNumber'] = crnProblem(buyer.idNumber);
  if (buyer.email && !isValidEmail(buyer.email)) errors['buyer.email'] = 'Enter a valid email address.';
}

// Loads the saved customer (this company's only) and copies its details; or reads the typed-in buyer.
export async function resolveBuyer({ companyId, body, invoiceType, existing, errors }) {
  const customerId = str(body.customerId);
  if (customerId) {
    if (!isObjectId(customerId)) {
      errors.customerId = 'Choose a customer from the list.';
      return { buyer: partyFromBody({}), customerId: undefined };
    }
    const customer = await Customer.findOne({ _id: customerId, companyId });
    if (!customer) {
      errors.customerId = 'That customer was not found.';
      return { buyer: partyFromBody({}), customerId: undefined };
    }
    const alreadyOnThis = existing?.customerId && String(existing.customerId) === customerId;
    if (!customer.isActive && !alreadyOnThis) {
      errors.customerId = 'That customer is deactivated and can’t be used on a new invoice.';
    }
    const buyer = partyFromCustomer(customer);
    // the saved record is what is checked, so a problem with it is reported on the customer field
    const recordErrors = {};
    checkBuyer(buyer, invoiceType, recordErrors);
    if (Object.keys(recordErrors).length > 0 && !errors.customerId) {
      errors.customerId = 'This customer’s saved details break the rules for a standard tax invoice (see the flag on the Customers screen). Edit the customer first.';
    }
    return { buyer, customerId: customer._id };
  }
  const buyer = partyFromBody(body.buyer);
  checkBuyer(buyer, invoiceType, errors);
  return { buyer, customerId: undefined };
}

// Checks every line and fills in the saved item's details where the line leaves them out.
export async function resolveLines({ companyId, body, existing, errors }) {
  const raw = Array.isArray(body.lines) ? body.lines : [];
  if (raw.length === 0) errors.lines = 'Add at least one line.';
  if (raw.length > MAX_LINES) errors.lines = `An invoice can have at most ${MAX_LINES} lines.`;

  const existingItemIds = new Set((existing?.itemIds || []).map(String));
  const lines = [];
  const itemIds = [];

  for (let i = 0; i < Math.min(raw.length, MAX_LINES); i += 1) {
    const r = raw[i] && typeof raw[i] === 'object' ? raw[i] : {};
    const key = (f) => `lines.${i}.${f}`;
    let item = null;
    const itemId = str(r.itemId);
    if (itemId) {
      item = isObjectId(itemId) ? await Item.findOne({ _id: itemId, companyId }) : null;
      if (!item) errors[key('itemId')] = 'That item was not found.';
      else if (!item.isActive && !existingItemIds.has(itemId)) errors[key('itemId')] = 'That item is deactivated and can’t be used on a new invoice.';
    }

    const nameEn = str(r.nameEn) || item?.nameEn || '';
    const nameAr = str(r.nameAr) || item?.nameAr || '';
    if (!nameEn && !nameAr) errors[key('nameEn')] = 'Enter the item name.';

    const quantity = num(r.quantity);
    if (!(quantity > 0) || quantity > 1_000_000) errors[key('quantity')] = 'Quantity must be more than 0.';
    else if (decimals(quantity) > 4) errors[key('quantity')] = 'Quantity can have at most 4 decimals.';

    const unitPrice = r.unitPrice === undefined || r.unitPrice === '' ? (item ? item.unitPrice : NaN) : num(r.unitPrice);
    if (!(unitPrice >= 0) || unitPrice > 1_000_000_000) errors[key('unitPrice')] = 'Enter a price of 0 or more.';
    else if (decimals(unitPrice) > 4) errors[key('unitPrice')] = 'Price can have at most 4 decimals.';

    const discountRaw = r.discount === undefined || r.discount === '' || r.discount === null ? 0 : num(r.discount);
    if (!(discountRaw >= 0)) errors[key('discount')] = 'Discount must be 0 or more.';
    else if (decimals(discountRaw) > 2) errors[key('discount')] = 'Discount can have at most 2 decimals.';
    else if (quantity > 0 && unitPrice >= 0 && Math.round(discountRaw * 100) > Math.round(quantity * unitPrice * 100)) {
      errors[key('discount')] = 'The discount can’t be more than the line amount.';
    }

    const vatCategory = str(r.vatCategory) || item?.vatCategory || '';
    let exemptionReasonCode = '';
    let reason = null;
    if (!ALL_VAT_CATEGORIES.includes(vatCategory)) {
      errors[key('vatCategory')] = 'Choose a VAT category.';
    } else if (vatCategory !== VAT_CATEGORIES.STANDARD) {
      exemptionReasonCode = str(r.exemptionReasonCode) || (item && item.vatCategory === vatCategory ? item.exemptionReasonCode : '');
      reason = REASON_BY_CODE.get(exemptionReasonCode);
      if (!exemptionReasonCode) errors[key('exemptionReasonCode')] = 'Choose the exemption reason.';
      else if (!reason || reason.category !== vatCategory) errors[key('exemptionReasonCode')] = 'Choose a reason from ZATCA’s list for this category.';
    }

    if (item) itemIds.push(item._id);
    lines.push({
      itemId: item?._id,
      nameEn: nameEn.slice(0, 200),
      nameAr: nameAr.slice(0, 200),
      unit: (str(r.unit) || item?.unit || '').slice(0, 40),
      quantity,
      unitPrice,
      discount: discountRaw || 0,
      vatCategory,
      exemptionReasonCode: reason ? exemptionReasonCode : '',
      exemptionReasonEn: reason ? reason.en : '',
      exemptionReasonAr: reason ? reason.ar : '',
    });
  }
  return { lines, itemIds };
}

// Adds the server's figures to each line and works out the document totals.
export function withFigures(lines, standardRatePercent) {
  const { lineFigures, totals } = computeDocument(lines, standardRatePercent);
  return { lines: lines.map((l, i) => ({ ...l, ...lineFigures[i] })), totals };
}
