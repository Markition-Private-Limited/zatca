import { isValidPhoneNumber } from 'libphonenumber-js/mobile';

export function isValidVatNumber(vat) {
  if (typeof vat !== 'string') return false;
  return /^3\d{13}3$/.test(vat);
}

export function isValidEmail(email) {
  if (typeof email !== 'string') return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

// A mobile number as one international number ("+9665XXXXXXXX"), or null when it is not a real one.
// Accepts what people type: spaces, dashes, brackets, "00" for "+", Arabic digits, and the Saudi local forms 05XXXXXXXX / 5XXXXXXXX.
export function normalizeMobile(input) {
  if (typeof input !== 'string') return null;
  let s = input.trim().replace(/[\s\-().]/g, '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
  if (s.startsWith('00')) s = `+${s.slice(2)}`;
  if (!s.startsWith('+')) {
    if (/^05\d{8}$/.test(s)) s = `+966${s.slice(1)}`;
    else if (/^5\d{8}$/.test(s)) s = `+966${s}`;
    else return null;
  }
  if (!/^\+[1-9]\d{6,14}$/.test(s)) return null;
  if (!isValidPhoneNumber(s)) return null; // real mobile ranges for that country (libphonenumber)
  return s;
}

// Why a password is not acceptable, or null when it is. (72 is the most bcrypt reads.)
export function passwordProblem(password) {
  if (typeof password !== 'string' || password.length < 8) return 'Password must be at least 8 characters.';
  if (password.length > 72) return 'Password must be at most 72 characters.';
  if (!/[A-Za-z\u0600-\u06FF]/.test(password) || !/\d/.test(password)) return 'Password must contain at least one letter and one number.';
  return null;
}

// the address people reach the app at: used for the links in emails
export const appUrl = () => (process.env.PUBLIC_BASE_URL || process.env.CLIENT_URL || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, '');

// ---- Saudi national address
// Returns { field: message } for what is wrong. requireAll = every part must be there (a seller, or a business customer);
// otherwise only what has been entered is checked.
const ADDRESS_RULES = [
  ['buildingNumber', 'building number', /^\d{4}$/, 'Building number must be exactly 4 digits.'],
  ['streetName', 'street', null, ''],
  ['district', 'district', null, ''],
  ['city', 'city', null, ''],
  ['postalCode', 'postal code', /^\d{5}$/, 'Postal code must be exactly 5 digits.'],
  ['additionalNumber', 'additional number', /^\d{4}$/, 'Additional number must be exactly 4 digits.'],
];
// additional number is only checked when entered, even where the rest is required (the company profile asks for it separately)
export function addressProblems(address = {}, { requireAll = false, requireAdditional = false } = {}) {
  const out = {};
  for (const [field, label, pattern, message] of ADDRESS_RULES) {
    const v = typeof address?.[field] === 'string' ? address[field].trim() : '';
    if (!v) {
      if (requireAll && (field !== 'additionalNumber' || requireAdditional)) out[field] = `Enter the ${label}.`;
    } else if (pattern && !pattern.test(v)) out[field] = message;
  }
  return out;
}
