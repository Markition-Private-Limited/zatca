// Rounding check: tricky invoices go through our maths, are signed, and are validated by ZATCA's SDK.
// Also prints where our figures differ from the figures ZATCA's rules give (VAT on the unrounded line amount,
// VAT per category on the category's taxable amount).
//   node scripts/check-rounding.mjs
import crypto from 'node:crypto';
import { computeDocument } from '../src/utils/money.js';
import { signInvoice } from '../src/zatca/sign.js';
import { FIRST_PREVIOUS_HASH } from '../src/zatca/xml.js';
import { sampleDoc } from '../src/zatca/testCertificate.js';
import { createSdk } from './sdkRun.mjs';

export const CASES = {
  'price with 3 decimals': [{ quantity: 3, unitPrice: 0.333, discount: 0, vatCategory: 'standard' }],
  'quantity 1.5, price 0.333': [{ quantity: 1.5, unitPrice: 0.333, discount: 0, vatCategory: 'standard' }],
  'quantity 46, price 2.175': [{ quantity: 46, unitPrice: 2.175, discount: 0, vatCategory: 'standard' }],
  'discount on 3-decimal price': [{ quantity: 7, unitPrice: 12.345, discount: 3.33, vatCategory: 'standard' }],
  'small amount 0.03': [{ quantity: 1, unitPrice: 0.03, discount: 0, vatCategory: 'standard' }],
  'ten lines of 0.03': Array.from({ length: 10 }, () => ({ quantity: 1, unitPrice: 0.03, discount: 0, vatCategory: 'standard' })),
  'thirty lines of 0.07': Array.from({ length: 30 }, () => ({ quantity: 1, unitPrice: 0.07, discount: 0, vatCategory: 'standard' })),
  'mixed categories': [
    { quantity: 1.5, unitPrice: 19.999, discount: 0.5, vatCategory: 'standard' },
    { quantity: 46, unitPrice: 0.333, discount: 0, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-35', exemptionReasonEn: 'Medicines and medical equipment' },
    { quantity: 3, unitPrice: 4.1666, discount: 0, vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-29', exemptionReasonEn: 'Financial services mentioned in Article 29 of the VAT Regulations' },
    { quantity: 2, unitPrice: 0.03, discount: 0, vatCategory: 'standard' },
  ],
  'many odd lines': Array.from({ length: 25 }, (_, i) => ({ quantity: 1.5 + (i % 4), unitPrice: 0.333 + i * 0.0117, discount: 0, vatCategory: 'standard' })),
};

// what ZATCA's rules give: line VAT on the unrounded line amount; category VAT = rounded (taxable x rate)
const r2 = (n) => Math.round(n * 100 + (n >= 0 ? 1e-7 : -1e-7)) / 100;
export function reference(lines, rate = 15) {
  let taxable = 0; let lineVatSum = 0; const cat = {};
  for (const l of lines) {
    const raw = l.quantity * l.unitPrice - (l.discount || 0);
    const rt = l.vatCategory === 'standard' ? rate : 0;
    lineVatSum += r2(raw * rt / 100);
    taxable += r2(raw);
    cat[l.vatCategory] = (cat[l.vatCategory] || 0) + r2(raw);
  }
  const catVat = r2((cat.standard || 0) * rate / 100);
  return { subtotal: r2(taxable), lineVatSum: r2(lineVatSum), categoryVat: catVat };
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('check-rounding.mjs')) {
  const sdk = createSdk();
  let bad = 0;
  for (const [name, lines] of Object.entries(CASES)) {
    const full = lines.map((l) => ({ nameEn: 'Item', nameAr: 'صنف', unit: 'PCE', discount: 0, exemptionReasonCode: '', exemptionReasonEn: '', exemptionReasonAr: '', ...l }));
    const { lineFigures, totals } = computeDocument(full, 15);
    const doc = sampleDoc({ uuid: crypto.randomUUID(), issuedAt: new Date(), lines: full.map((l, i) => ({ ...l, ...lineFigures[i] })), totals });
    const ref = reference(full);
    const res = sdk.validate(signInvoice(doc, { ...sdk.material, icv: 1, previousHash: FIRST_PREVIOUS_HASH }).xml);
    const diff = ref.categoryVat !== totals.byCategory.standard.vat || ref.subtotal !== totals.subtotal;
    console.log(`${res.pass && !res.problems.some((p) => /BR-CO|BR-S|BR-Z|BR-E/.test(p)) ? 'PASS' : 'FAIL'}  ${name}  ours: subtotal ${totals.subtotal} vat ${totals.totalVat} total ${totals.grandTotal} | rules: subtotal ${ref.subtotal} category-vat ${ref.categoryVat}${diff ? '  <-- DIFFERENT' : ''}`);
    for (const p of res.problems) console.log('     ', p.slice(0, 600));
    if (!res.pass) bad += 1;
  }
  sdk.close();
  process.exit(bad ? 1 : 0);
}
