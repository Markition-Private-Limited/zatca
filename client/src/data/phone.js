// Mobile numbers: a country (dial code) and the number without it, kept apart while someone types and joined into one
// international number ("+9665XXXXXXXX") when it is sent. Countries, dial codes and number rules come from
// libphonenumber-js; the server checks the same rules again.
import { getCountries, getCountryCallingCode, isValidPhoneNumber } from 'libphonenumber-js/mobile';

const names = (lang) => new Intl.DisplayNames([lang], { type: 'region' });
const en = names('en');
const ar = names('ar');

export const COUNTRIES = getCountries()
  .map((code) => ({ code, dial: getCountryCallingCode(code), en: en.of(code), ar: ar.of(code) }))
  .sort((a, b) => (a.code === 'SA' ? -1 : b.code === 'SA' ? 1 : a.en.localeCompare(b.en)));

export const DEFAULT_PHONE = { country: 'SA', digits: '' };

export const countryOf = (code) => COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];

// the digits in some text, with Arabic digits turned into 0-9
export const digitsIn = (text) => String(text ?? '').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');

// what was typed, without the leading 0 some countries write before the number, or the dial code if it was typed too
export function nationalDigits(country, text) {
  const dial = countryOf(country).dial;
  let d = digitsIn(text);
  if (d.startsWith('00' + dial)) d = d.slice(2 + dial.length);
  else if (d.startsWith(dial) && (country !== 'SA' || d.length > 9)) d = d.slice(dial.length);
  return d.replace(/^0+/, '');
}

// Saudi mobile numbers are shown as 5X XXX XXXX
export function formatNational(country, digits) {
  if (country !== 'SA') return digits;
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 9)].filter(Boolean).join(' ');
}

export function phoneProblem({ country, digits }) {
  const d = nationalDigits(country, digits);
  if (!d) return { en: 'Enter your mobile number.', ar: 'أدخل رقم جوالك.' };
  if (!isValidPhoneNumber(d, country)) {
    return country === 'SA'
      ? { en: 'A Saudi mobile number has 9 digits and starts with 5, for example 50 123 4567.', ar: 'رقم الجوال السعودي من 9 أرقام ويبدأ بـ 5، مثل 50 123 4567.' }
      : { en: 'Enter a valid mobile number for the chosen country.', ar: 'أدخل رقم جوال صحيحًا للدولة المختارة.' };
  }
  return null;
}

export const toInternational = ({ country, digits }) => `+${countryOf(country).dial}${nationalDigits(country, digits)}`;
