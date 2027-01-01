// Sandbox only: which VAT number is inside the certificates the sandbox gives us?   node scripts/live/cert-probe.mjs
import crypto from 'node:crypto';
import { startLive } from './harness.mjs';
import { pemFromBase64 } from '../../src/zatca/x509.js';

const live = await startLive({ dbName: `zatca_probe_${Date.now()}` });
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId });
const show = (name, cert) => {
  const x = new crypto.X509Certificate(pemFromBase64(cert));
  console.log(`${name}\n  subject: ${x.subject.replace(/\n/g, ' | ')}\n  issuer:  ${x.issuer.replace(/\n/g, ' | ')}\n  altName: ${x.subjectAltName || ''}\n  serial:  ${x.serialNumber}  from ${x.validFrom} to ${x.validTo}`);
};
console.log('company VAT sent in our CSR: 399999999900003');
show('COMPLIANCE certificate', ob.complianceCertificate);
show('PRODUCTION certificate', ob.productionCertificate);
await live.close();
process.exit(0);
