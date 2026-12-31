// Sandbox experiment for the counter / previous-hash rules (development only, sandbox only). It prints what the sandbox
// answers; it is NOT ZATCA's written rule.   node scripts/live/chain-live.mjs
import { startLive, line } from './harness.mjs';
import { defaultZatcaClient as zatca } from '../../src/zatca/client.js';
import { decryptSecret } from '../../src/zatca/secretBox.js';
import { signInvoice } from '../../src/zatca/sign.js';
import { loadSigningMaterial } from '../../src/zatca/issue.js';
import { sampleDoc } from '../../src/zatca/testCertificate.js';
import crypto from 'node:crypto';

const live = await startLive();
const { Invoice } = await import('../../src/models/Invoice.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
await live.onboard();
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+productionSecretEncrypted productionCertificate');
const creds = { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) };

const issue = async (label, unitPrice) => {
  const r = await live.call('POST', '/api/invoices', { invoiceType: 'simplified', lines: [line({ unitPrice })], issue: true });
  if (r.status >= 300) throw new Error(`${label} not issued: ${r.status}`);
  return Invoice.findOne({ companyId: live.companyId }).sort({ 'zatca.icv': -1 });
};
const send = async (label, inv, { hash, xml } = {}) => {
  const res = await zatca.submitDocument({ kind: 'reporting', ...creds, invoiceHash: hash || inv.zatca.hash, uuid: inv.uuid, xmlBase64: Buffer.from(xml || inv.zatca.xml).toString('base64') });
  const msgs = [...res.errors, ...res.warnings].map((m) => m.code).join(',');
  console.log(`${label.padEnd(44)} icv ${String(inv.zatca.icv).padStart(2)}  -> HTTP ${res.httpStatus} ${res.outcome}${msgs ? '  [' + msgs + ']' : ''}`);
  return res;
};

const A = await issue('A', 10);
const B = await issue('B', 20);
const C = await issue('C', 30);   // generated after B, so its previous hash is B's hash
console.log('chain check: C.previousHash == B.hash ?', C.zatca.previousHash === B.zatca.hash, '| B.previousHash == A.hash ?', B.zatca.previousHash === A.zatca.hash);

await send('A  (valid)', A);
await send('B  (sent with a WRONG invoice hash)', B, { hash: crypto.createHash('sha256').update('wrong').digest('base64') });
await send('C  (B was rejected; C.previousHash = B hash)', C);
const D = await issue('D', 20);   // the corrected B: a brand-new document, previous hash = C's hash
console.log('D.previousHash == C.hash ?', D.zatca.previousHash === C.zatca.hash, '| D.icv', D.zatca.icv);
await send('D  (corrected B, new document)', D);
await send('D again (same document: "lost answer" retry)', D);
await send('B again (rejected one, correct hash, same doc)', B);

// control: does the sandbox check the previous hash at all? sign a document with a WRONG previous hash
const material = await loadSigningMaterial(live.companyId);
const E = await Invoice.findOne({ companyId: live.companyId }).sort({ 'zatca.icv': -1 });
const doc = sampleDoc({ uuid: crypto.randomUUID(), issuedAt: new Date(), number: 'CTRL-1', seller: E.seller, lines: E.lines.map((l) => ({ ...l.toObject() })), totals: E.totals.toObject?.() || E.totals });
const bad = signInvoice(doc, { ...material, icv: E.zatca.icv + 1, previousHash: crypto.createHash('sha256').update('not the real previous document').digest('base64') });
await send('CONTROL: wrong previous hash', { uuid: doc.uuid, zatca: { icv: E.zatca.icv + 1, hash: bad.hash } }, { hash: bad.hash, xml: bad.xml });
const skip = signInvoice({ ...doc, uuid: crypto.randomUUID() }, { ...material, icv: E.zatca.icv + 50, previousHash: E.zatca.hash });
await send('CONTROL: counter jumps ahead by 50', { uuid: doc.uuid, zatca: { icv: E.zatca.icv + 50, hash: skip.hash } }, { hash: skip.hash, xml: skip.xml });
await live.close();
