// Figures and text shared by the invoice and customer pages.
// Demo maths only: the real VAT engine is a later module.
import { DEMO_VAT } from './demoVat.js';

export const money = (n) => `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export const round = (n) => Math.round(n * 100) / 100;

// The standard rate is the platform's one central setting: it starts as the demo's value and is replaced by what the
// server answers as soon as the app has loaded it (see context/VatContext.jsx). No other file repeats it.
let standardRate = DEMO_VAT.standardRate / 100;
export const setStandardRate = (percent) => {
  standardRate = percent / 100;
};

// 'Standard 15%' is the name the demo data gives the standard category, whatever the rate is now
export const vatRate = (category) => (category === 'Standard 15%' ? standardRate : 0);

export function lineTotals({ qty, unitPrice, discount, vatCategory }) {
  const net = round(qty * unitPrice - discount);
  const vat = round(net * vatRate(vatCategory));
  return { net, vat, total: round(net + vat) };
}

export function invoiceTotals(lines) {
  const totals = lines.map(lineTotals);
  const sum = (key) => round(totals.reduce((all, line) => all + line[key], 0));
  return { net: sum('net'), vat: sum('vat'), total: sum('total') };
}

// Drafts and void documents don't count. Credit notes are negative, so they come off the total.
export function salesTotals(invoices) {
  const counted = invoices.filter((inv) => inv.status === 'Issued' || inv.status === 'Paid');
  const { total, vat } = invoiceTotals(counted.flatMap((inv) => inv.lines));
  return { sales: total, vat, count: counted.length };
}

// yyyy-mm-dd in local time, so an invoice made late in the evening keeps its own day
export const dayOf = (date) => new Date(date).toLocaleDateString('en-CA');
export const isThisMonth = (inv) => dayOf(inv.issueDate).slice(0, 7) === dayOf(new Date()).slice(0, 7);

// "22 Dec 2026", or "22 Dec 2026, 18:54" with the time
export const formatDate = (date, withTime) =>
  new Date(date).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime && { hour: '2-digit', minute: '2-digit' }),
  });

// a draft isn't issued yet, so the lists show no date for it
export const issueDate = (inv) => (inv.status === 'Draft' ? '—' : formatDate(inv.issueDate));

// "2201 Olaya St, Al Olaya, Riyadh 12211, Saudi Arabia", without the parts that are blank
export function addressOf(customer) {
  const { buildingNumber, street = customer.streetName, district, city, postalCode } = customer;
  const parts = [[buildingNumber, street], [district], [city, postalCode]]
    .map((part) => part.filter(Boolean).join(' '))
    .filter(Boolean);
  return parts.length ? [...parts, 'Saudi Arabia'].join(', ') : '';
}
