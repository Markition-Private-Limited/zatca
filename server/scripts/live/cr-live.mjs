// Sandbox only: what does ZATCA's sandbox say about different seller / buyer commercial registration (CRN) numbers?
//   node scripts/live/cr-live.mjs
import { startLive, line } from './harness.mjs';
const live = await startLive({ dbName: `zatca_cr_${Date.now()}` });
const { Invoice } = await import('../../src/models/Invoice.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
const { decryptSecret } = await import('../../src/zatca/secretBox.js');
const { createZatcaClient } = await import('../../src/zatca/client.js');
const client = createZatcaClient();
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+productionSecretEncrypted productionCertificate');
const creds = { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) };
const address = { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' };
const profile = { legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber: '399999999900003', address };
const buyerWith = (idNumber) => ({ nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', idType: 'CRN', idNumber, address: { ...address, streetName: 'King Fahd Road' } });
const VALUES = process.env.CR_VALUES ? process.env.CR_VALUES.split(',') : ['1010010000', '123', '10100100001', 'ABCDEFGHIJ', '0000000000', '1010010000 ', ''];
async function send(label, type, body) {
  const r = await live.call('POST', '/api/invoices', { invoiceType: type, lines: [line()], issue: true, ...body });
  if (r.status >= 300) return console.log(label.padEnd(44), 'not issued:', r.status, JSON.stringify(r.body).slice(0, 100));
  const inv = await Invoice.findById(r.body.invoice.id);
  const res = await client.submitDocument({ kind: type === 'standard' ? 'clearance' : 'reporting', ...creds, invoiceHash: inv.zatca.hash, uuid: inv.uuid, xmlBase64: Buffer.from(inv.zatca.xml, 'utf8').toString('base64'), clearanceStatus: type === 'standard' ? '1' : '0' });
  const codes = [...res.errors.map((e) => `E:${e.code}`), ...res.warnings.map((w) => `W:${w.code}`)].join(' ');
  console.log(label.padEnd(44), res.outcome.padEnd(9), res.httpStatus, codes);
  for (const m of [...res.errors, ...res.warnings].filter((m) => /F-08|F-13|CRN|identif/i.test(m.code + m.message))) console.log('     ', m.code, '|', m.message.slice(0, 230));
}
console.log('--- SELLER CR number (simplified invoice)');
for (const v of VALUES) {
  const c = await live.call('PUT', '/api/company', { ...profile, crNumber: v });
  if (c.status !== 200) { console.log(JSON.stringify(v).padEnd(44), 'company refused:', JSON.stringify(c.body).slice(0, 80)); continue; }
  await send(`seller ${JSON.stringify(v)}`, 'simplified', {});
}
await live.call('PUT', '/api/company', { ...profile, crNumber: '1010010000' });
console.log('--- BUYER CRN (standard invoice)');
for (const v of VALUES) await send(`buyer ${JSON.stringify(v)}`, 'standard', { buyer: buyerWith(v) });
await live.close();
process.exit(0);
