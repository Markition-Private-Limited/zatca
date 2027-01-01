// Sandbox only: which certificate + secret does the sandbox want for Reporting and Clearance?
//   node scripts/live/cert-choice-live.mjs
import { startLive, line } from './harness.mjs';
const SAMPLE = '399999999900003';
const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' } };

for (const vat of ['311111111100003', SAMPLE]) {
  const live = await startLive({ dbName: `zatca_cc_${Date.now()}`, vatNumber: vat });
  const { Invoice } = await import('../../src/models/Invoice.js');
  const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
  const { decryptSecret } = await import('../../src/zatca/secretBox.js');
  const { createZatcaClient } = await import('../../src/zatca/client.js');
  const client = createZatcaClient();
  await live.onboard();
  const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+productionSecretEncrypted +complianceSecretEncrypted productionCertificate complianceCertificate');
  const sets = {
    production: { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) },
    compliance: { certificate: ob.complianceCertificate, secret: decryptSecret(ob.complianceSecretEncrypted) },
  };
  console.log(`\n=== company VAT ${vat}${vat === SAMPLE ? '  (= the sample VAT)' : ''}`);
  for (const [kind, type] of [['reporting', 'simplified'], ['clearance', 'standard']]) {
    for (const which of ['production', 'compliance']) {
      const r = await live.call('POST', '/api/invoices', { invoiceType: type, ...(type === 'standard' ? { buyer } : {}), lines: [line()], issue: true });
      const inv = await Invoice.findById(r.body.invoice.id);
      const res = await client.submitDocument({ kind, ...sets[which], invoiceHash: inv.zatca.hash, uuid: inv.uuid, xmlBase64: Buffer.from(inv.zatca.xml, 'utf8').toString('base64'), clearanceStatus: kind === 'clearance' ? '1' : '0' });
      const codes = [...res.errors.map((e) => 'E:' + e.code), ...res.warnings.map((w) => 'W:' + w.code)].join(' ');
      console.log(`${type.padEnd(10)} ${kind.padEnd(9)} with ${which.padEnd(10)} certificate -> ${res.outcome.toUpperCase().padEnd(9)} http ${res.httpStatus}  ${codes}`);
    }
  }
  await live.close();
}
process.exit(0);
