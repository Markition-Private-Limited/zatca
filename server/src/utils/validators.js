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
