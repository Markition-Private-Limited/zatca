// Figures and words for the real (server-backed) invoice screens.
import { TYPE_LABELS } from '../components/Bilingual.jsx';

export const sar = (n) => `SAR ${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
export const plain = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// Dates are shown in Riyadh time, the same as on the PDF and in the reports
export const riyadhDate = (date, withTime) =>
  new Date(date).toLocaleString('en-GB', {
    timeZone: 'Asia/Riyadh',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime && { hour: '2-digit', minute: '2-digit', hour12: false }),
  });
export const riyadhToday = () => new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);

// the status badge and the type words are keyed by these names
export const STATUS_KEY = { draft: 'Draft', issued: 'Issued', pending: 'Pending', cleared: 'Cleared', reported: 'Reported', rejected: 'Rejected' };
// a document's status as shown: its ZATCA status when it has one (Phase 2), otherwise Draft or Issued
export const shownStatus = (inv) => STATUS_KEY[inv.zatcaStatus || inv.status] || 'Draft';
export const typeKey = (docType, invoiceType) =>
  docType === 'credit_note' ? 'Credit Note' : docType === 'debit_note' ? 'Debit Note' : invoiceType === 'standard' ? 'Standard Tax Invoice' : 'Simplified Tax Invoice';
export const typeLabel = (docType, invoiceType) => TYPE_LABELS[typeKey(docType, invoiceType)];

// ---- the figures a form shows while someone types.
// They follow the server's rules exactly (ZATCA's rounding: line VAT from the unrounded line amount, category VAT = rounded taxable x rate), but they are
// only a preview: once saved, the server's figures are the ones that count and the screen shows those.
// the same rounding as the server (money.js): half up, with a hair of tolerance for binary fractions
const half = (n) => Math.round(n + (n >= 0 ? 1e-9 : -1e-9));
const h = (n) => half(Number(n || 0) * 100);

export function previewLine({ quantity, unitPrice, discount, vatCategory }, ratePercent) {
  const rawGross = Number((Number(quantity || 0) * Number(unitPrice || 0) * 100).toFixed(6));
  const gross = half(rawGross);
  const cut = Math.min(h(discount), Math.max(gross, 0));
  const rawNet = rawGross - cut;
  const net = half(rawNet);
  const vat = vatCategory === 'standard' ? half(Number(((rawNet * Number(ratePercent)) / 100).toFixed(6))) : 0;
  return { gross: gross / 100, net: net / 100, vat: vat / 100, total: (net + vat) / 100 };
}

export function previewTotals(lines, ratePercent) {
  let net = 0;
  let standardNet = 0;
  let gross = 0;
  for (const line of lines) {
    const p = previewLine(line, ratePercent);
    net += h(p.net);
    if (line.vatCategory === 'standard') standardNet += h(p.net);
    gross += h(p.gross);
  }
  // VAT is worked out on the standard-rate total, not added up from rounded line VATs
  const vat = half(Number(((standardNet * Number(ratePercent)) / 100).toFixed(6)));
  return { gross: gross / 100, discount: (gross - net) / 100, net: net / 100, vat: vat / 100, total: (net + vat) / 100 };
}
