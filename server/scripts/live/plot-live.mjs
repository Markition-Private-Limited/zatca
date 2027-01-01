// Sandbox only: does ZATCA's sandbox accept a seller and a buyer without an additional number (PlotIdentification)?
//   node scripts/live/plot-live.mjs
import { startLive, line } from './harness.mjs';
const live = await startLive({ dbName: `zatca_plot_${Date.now()}` });
const { Invoice } = await import('../../src/models/Invoice.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
const { decryptSecret } = await import('../../src/zatca/secretBox.js');
const { createZatcaClient } = await import('../../src/zatca/client.js');
const client = createZatcaClient();
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+productionSecretEncrypted productionCertificate');
const creds = { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) };
const address = { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '' };
const put = await live.call('PUT', '/api/company', { legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber: '399999999900003', crNumber: '1010010000', address });
console.log('company without additional number saved:', put.status);
const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', address: { ...address, streetName: 'King Fahd Road' } };
for (const [type, body] of [['simplified', {}], ['standard', { buyer }]]) {
  const r = await live.call('POST', '/api/invoices', { invoiceType: type, lines: [line()], issue: true, ...body });
  const inv = await Invoice.findById(r.body.invoice.id);
  console.log(type, 'has PlotIdentification in the XML:', inv.zatca.xml.includes('PlotIdentification'));
  const res = await client.submitDocument({ kind: type === 'standard' ? 'clearance' : 'reporting', ...creds, invoiceHash: inv.zatca.hash, uuid: inv.uuid, xmlBase64: Buffer.from(inv.zatca.xml, 'utf8').toString('base64'), clearanceStatus: type === 'standard' ? '1' : '0' });
  console.log('  sandbox:', res.outcome, res.httpStatus, [...res.errors.map((e) => 'E:' + e.code), ...res.warnings.map((w) => 'W:' + w.code)].join(' '));
}
await live.close();
process.exit(0);
