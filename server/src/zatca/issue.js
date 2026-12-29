import { Invoice } from '../models/Invoice.js';
import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { HttpError } from '../utils/http.js';
import { decryptSecret } from './secretBox.js';
import { FIRST_PREVIOUS_HASH } from './xml.js';
import { signInvoice } from './sign.js';

// What a Phase 2 company needs to sign with: its private key and its production certificate.
export async function loadSigningMaterial(companyId) {
  const ob = await ZatcaOnboarding.findOne({ companyId, status: 'connected' }).select('+privateKeyEncrypted productionCertificate');
  if (!ob?.productionCertificate || !ob.privateKeyEncrypted) {
    throw new HttpError(409, {
      code: 'PHASE2_NOT_READY',
      error: 'This company is set to Phase 2 but has no usable ZATCA certificate. Run the ZATCA setup again.',
    });
  }
  return { privateKeyPem: decryptSecret(ob.privateKeyEncrypted), certificate: ob.productionCertificate };
}

// Signs one document as the next in the company's chain: counter = the last counter + 1, previous hash = the last hash.
// Two documents issued at the same moment read the same "last" one; the database's unique index on
// (company, counter) lets only one of them be stored, and the other asks again (see withNextSequence), so the counter
// never skips and never repeats, and every hash points at the document right before it.
export async function sealPhase2(companyId, material, doc) {
  const last = await Invoice.findOne({ companyId, 'zatca.icv': { $type: 'number' } })
    .sort({ 'zatca.icv': -1 })
    .select('zatca.icv zatca.hash')
    .lean();
  const icv = (last?.zatca?.icv || 0) + 1;
  const previousHash = last?.zatca?.hash || FIRST_PREVIOUS_HASH;
  const signed = signInvoice(doc, { ...material, icv, previousHash });
  return {
    qr: signed.qr,
    zatca: { icv, hash: signed.hash, previousHash, xml: signed.xml, status: 'pending_submission', signedAt: new Date() },
  };
}
