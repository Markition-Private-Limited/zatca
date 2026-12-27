// The demo site has no server, so it checks the forms itself, with the same rules and the same words as the
// server (server/src/controllers/customerController.js and itemController.js). Signed-in accounts never use this:
// there the server is the one that decides, and the form shows what the server says.
import { DEMO_VAT } from '../demoVat.js';

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const ADDRESS = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode', 'additionalNumber'];
const ADDRESS_NAME = { buildingNumber: 'building number', streetName: 'street', district: 'district', city: 'city', postalCode: 'postal code', additionalNumber: 'additional number' };
const DIGITS = { buildingNumber: [4, 'Building number must be 4 digits.'], postalCode: [5, 'Postal code must be 5 digits.'], additionalNumber: [4, 'Additional number must be 4 digits.'] };

export const FIELDS_MESSAGE = 'Please correct the highlighted fields.';

// an error shaped like the one the server's answer makes, so the forms handle both the same way
export function invalid(fields) {
  return Object.assign(new Error(FIELDS_MESSAGE), { status: 400, data: { error: FIELDS_MESSAGE, fields } });
}

export function validateCustomer(values) {
  const f = {};
  const business = values.type === 'business';
  const v = Object.fromEntries(Object.keys(values).map((k) => [k, text(values[k])]));

  if (!['business', 'individual'].includes(v.type)) f.type = 'Choose business or individual.';
  if (!v.nameEn && !v.nameAr) f.nameEn = 'Enter a name in English or Arabic.';
  if (v.vatNumber) {
    if (!/^3\d{13}3$/.test(v.vatNumber)) f.vatNumber = 'VAT number must be exactly 15 digits, starting and ending with 3.';
  } else if (business) {
    f.vatNumber = 'A business customer needs a VAT number.';
  }
  for (const k of ADDRESS) {
    if (!v[k]) {
      if (business) f[k] = `Enter the ${ADDRESS_NAME[k]}.`;
    } else if (DIGITS[k] && !new RegExp(`^\\d{${DIGITS[k][0]}}$`).test(v[k])) {
      f[k] = DIGITS[k][1];
    }
  }
  if (v.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)) f.email = 'Enter a valid email address.';
  return f;
}

// `others` are the other items, to check that the code is not already taken
export function validateItem(values, others) {
  const f = {};
  const v = Object.fromEntries(Object.entries(values).map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]));

  if (!v.nameEn && !v.nameAr) f.nameEn = 'Enter a name in English or Arabic.';
  const price = v.unitPrice === '' || v.unitPrice == null ? NaN : Number(v.unitPrice);
  if (!Number.isFinite(price) || price < 0) f.unitPrice = 'Enter a unit price of 0 or more.';
  if (v.code && others.some((o) => o.code.toLowerCase() === v.code.toLowerCase())) f.code = 'This item code is already used in your company.';

  if (!DEMO_VAT.categories.includes(v.vatCategory)) {
    f.vatCategory = 'Choose a VAT category.';
  } else if (v.vatCategory !== 'standard') {
    const reason = DEMO_VAT.exemptionReasons.find((r) => r.code === v.exemptionReasonCode);
    if (!v.exemptionReasonCode) f.exemptionReasonCode = 'Choose the exemption reason.';
    else if (reason?.category !== v.vatCategory) f.exemptionReasonCode = 'Choose a reason from the list for this VAT category.';
  }
  return f;
}
