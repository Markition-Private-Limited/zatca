// Sandbox only: which call renews a certificate, and with which credentials?   node scripts/live/renew-probe.mjs
// Throw-away local database. Prints status codes and ZATCA's error codes only, never a key, certificate, secret or code.
import { startLive } from './harness.mjs';
import { buildCsr } from '../../src/zatca/csr.js';
import { generateSigningKeyPair } from '../../src/zatca/keys.js';
import { decryptSecret } from '../../src/zatca/secretBox.js';
import { SANDBOX_BASE_URL } from '../../src/zatca/client.js';

const live = await startLive({ dbName: `zatca_renew_${Date.now()}` });
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
const { Company } = await import('../../src/models/Company.js');
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+productionSecretEncrypted +complianceSecretEncrypted');
const company = await Company.findById(live.companyId);
const b64 = (t) => Buffer.from(t, 'utf8').toString('base64');
const basic = (cert, secret) => `Basic ${b64(`${b64(cert)}:${secret}`)}`;
const oldProd = basic(ob.productionCertificate, decryptSecret(ob.productionSecretEncrypted));
const oldComp = basic(ob.complianceCertificate, decryptSecret(ob.complianceSecretEncrypted));
const newCsr = async () => { const k = generateSigningKeyPair(); return b64(await buildCsr({ company, privateKeyPem: k.privateKeyPem, publicKeyPem: k.publicKeyPem, environment: 'sandbox' })); };
const send = async (label, method, path, headers, body) => {
  const r = await fetch(SANDBOX_BASE_URL + path, { method, headers: { 'Content-Type': 'application/json', 'Accept-Version': 'V2', ...headers }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => null);
  console.log(label.padEnd(58), r.status, j?.dispositionMessage || (j?.errors || []).map((e) => e.code).join(',') || (typeof j === 'string' ? j : ''));
  return j;
};
const OTP = '123345';
await send('A  PATCH renew, auth = CURRENT production cert', 'PATCH', '/production/csids', { OTP, Authorization: oldProd }, { csr: await newCsr() });
await send('B  PATCH renew, auth = OLD compliance cert', 'PATCH', '/production/csids', { OTP, Authorization: oldComp }, { csr: await newCsr() });
await send('C  PATCH renew, no Authorization', 'PATCH', '/production/csids', { OTP }, { csr: await newCsr() });
const fresh = await send('D  POST /compliance (new CSR, new OTP)', 'POST', '/compliance', { OTP }, { csr: await newCsr() });
if (fresh?.binarySecurityToken) {
  const newComp = `Basic ${b64(`${fresh.binarySecurityToken}:${fresh.secret}`)}`;
  await send('E  PATCH renew, auth = NEW compliance cert (same CSR style)', 'PATCH', '/production/csids', { OTP, Authorization: newComp }, { csr: await newCsr() });
  await send('F  POST /production/csids (first-time call) with new compliance', 'POST', '/production/csids', { Authorization: newComp }, { compliance_request_id: String(fresh.requestID) });
}
await live.close();
process.exit(0);
