// Issues the rounding cases as real invoices through the app (real onboarding on ZATCA's sandbox, real signing), then runs
// ZATCA's SDK validator on each issued XML. Development only.   node scripts/live/rounding-live.mjs
import { startLive } from './harness.mjs';
import { createSdk } from '../sdkRun.mjs';
import { CASES } from '../check-rounding.mjs';

const live = await startLive();
const { Invoice } = await import('../../src/models/Invoice.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('complianceCertificate');
const sdk = createSdk(undefined, { certificate: ob.complianceCertificate });
let bad = 0;
for (const [name, raw] of Object.entries(CASES)) {
  const lines = raw.map((l) => ({ nameEn: 'Item', nameAr: 'صنف', unit: 'PCE', discount: 0, ...l, unitPrice: Number(Number(l.unitPrice).toFixed(4)) }));
  const r = await live.call('POST', '/api/invoices', { invoiceType: 'simplified', lines, issue: true });
  if (r.status >= 300) { console.log('FAIL (not issued)', name, r.status, JSON.stringify(r.body).slice(0, 300)); bad += 1; continue; }
  const inv = await Invoice.findOne({ companyId: live.companyId }).sort({ 'zatca.icv': -1 });
  const res = sdk.validate(inv.zatca.xml, { pih: inv.zatca.previousHash });
  const t = inv.totals;
  console.log(`${res.pass && !res.problems.length ? 'PASS' : 'FAIL'}  ${inv.number}  ${name}  | net ${t.subtotal}  vat ${t.totalVat}  total ${t.grandTotal}`);
  for (const p of res.problems) console.log('     ', p.slice(0, 400));
  if (process.env.DEBUG_SDK && res.problems.length) console.log(res.out.slice(-1500), '\nPIH tag:', inv.zatca.previousHash);
  if (!res.pass || res.problems.length) bad += 1;
}
sdk.close();
await live.close();
process.exit(bad ? 1 : 0);
