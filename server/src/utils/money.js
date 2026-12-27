import { ALL_VAT_CATEGORIES, EXEMPTION_REASONS, VAT_CATEGORIES } from '../constants/vat.js';

// All money maths is done in whole halalas (1 SAR = 100 halalas), so no floating point error can creep
// into a total. Amounts are stored in SAR rounded to 2 decimals.
const half = (n) => Math.round(n + (n >= 0 ? 1e-9 : -1e-9));
export const toHalalas = (sar) => half(Number(sar) * 100);
export const toSar = (halalas) => halalas / 100;

// Works out one line and the totals of a whole document. This is the ONLY place the figures are
// calculated; whatever the screen shows, these are the numbers that get saved.
//
// line:  { quantity, unitPrice (SAR, excl. VAT), discount (SAR), vatCategory }
// rate:  the standard VAT rate in percent, from the central platform setting
export function computeLine(line, standardRatePercent) {
  const gross = half(Number(line.quantity) * Number(line.unitPrice) * 100);
  const discount = toHalalas(line.discount || 0);
  const net = gross - discount;
  const ratePercent = line.vatCategory === VAT_CATEGORIES.STANDARD ? Number(standardRatePercent) : 0;
  const vat = half((net * ratePercent) / 100);
  return { gross, discount, net, vat, total: net + vat, ratePercent };
}

export function computeDocument(lines, standardRatePercent) {
  const byCategory = {};
  for (const c of ALL_VAT_CATEGORIES) {
    byCategory[c] = { taxable: 0, vat: 0, ratePercent: c === VAT_CATEGORIES.STANDARD ? Number(standardRatePercent) : 0 };
  }
  let gross = 0;
  let discount = 0;
  let taxable = 0;
  let vat = 0;
  const computed = lines.map((line) => {
    const r = computeLine(line, standardRatePercent);
    gross += r.gross;
    discount += r.discount;
    taxable += r.net;
    vat += r.vat;
    byCategory[line.vatCategory].taxable += r.net;
    byCategory[line.vatCategory].vat += r.vat;
    return r;
  });

  const lineFigures = computed.map((r) => ({
    grossAmount: toSar(r.gross),
    discount: toSar(r.discount),
    taxableAmount: toSar(r.net),
    vatRate: r.ratePercent,
    vatAmount: toSar(r.vat),
    lineTotal: toSar(r.total),
  }));

  return {
    lineFigures,
    totals: {
      grossTotal: toSar(gross),
      totalDiscount: toSar(discount),
      subtotal: toSar(taxable), // total excluding VAT, after discounts
      totalVat: toSar(vat),
      grandTotal: toSar(taxable + vat),
      byCategory: Object.fromEntries(
        Object.entries(byCategory).map(([k, v]) => [k, { taxable: toSar(v.taxable), vat: toSar(v.vat), ratePercent: v.ratePercent }])
      ),
    },
  };
}

export const REASON_BY_CODE = new Map(EXEMPTION_REASONS.map((r) => [r.code, r]));
