import { Invoice } from '../models/Invoice.js';
import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { HttpError } from '../utils/http.js';
import { decryptSecret } from './secretBox.js';
import { FIRST_PREVIOUS_HASH } from './xml.js';
import { signInvoice } from './sign.js';
import { certificateMatchesKey, certificateValidity } from './x509.js';
import * as dev from './devSwitches.js';

// "31 Dec 2031", in Saudi time like the rest of the app
export const saudiDate = (d) => new Date(d).toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh', day: 'numeric', month: 'short', year: 'numeric' });

// Which certificate signs the documents.
// Normal rule: the production certificate, which must belong to the company's private key (checked here every time).
// SANDBOX-ONLY WORKAROUND: ZATCA's sandbox answers the Production CSID call with a fixed sample certificate that is NOT
// made from our key, so a signature made with our key can never verify against it. In the sandbox (and only there) we
// sign with the compliance certificate instead, which is made from our CSR and does match our key.
// In simulation and production a mismatch is an error: nothing is signed.
export function chooseSigningCertificate(ob, privateKeyPem) {
  if (certificateMatchesKey(ob.productionCertificate, privateKeyPem)) return { certificate: ob.productionCertificate, workaround: false };
  if (ob.environment === 'sandbox' && ob.complianceCertificate && certificateMatchesKey(ob.complianceCertificate, privateKeyPem)) {
    return { certificate: ob.complianceCertificate, workaround: true };
  }
  return null;
}

// What a Phase 2 company needs to sign with: its private key and the certificate chosen above.
export async function loadSigningMaterial(companyId) {
  const ob = await ZatcaOnboarding.findOne({ companyId, status: 'connected' }).select('+privateKeyEncrypted productionCertificate complianceCertificate environment');
  if (!ob?.productionCertificate || !ob.privateKeyEncrypted) {
    throw new HttpError(409, {
      code: 'PHASE2_NOT_READY',
      error: 'This company is set to Phase 2 but has no usable ZATCA certificate. Run the ZATCA setup again.',
    });
  }
  const privateKeyPem = decryptSecret(ob.privateKeyEncrypted);
  const chosen = chooseSigningCertificate(ob, privateKeyPem);
  if (!chosen) {
    throw new HttpError(409, {
      code: 'CERTIFICATE_KEY_MISMATCH',
      error: 'The ZATCA certificate does not belong to this company’s signing key, so nothing was signed. Contact support.',
    });
  }
  // A certificate that has ended can't sign new documents: ZATCA would refuse them. (Documents signed before it ended, and
  // not yet sent, are sent as they are: ZATCA decides.) The fix is a renewal, which the message points to.
  const endsAt = dev.certificateExpiryOverride(companyId) || certificateValidity(chosen.certificate).validTo;
  if (endsAt.getTime() <= dev.now().getTime()) {
    throw new HttpError(409, {
      code: 'CERTIFICATE_EXPIRED',
      error: `The ZATCA certificate expired on ${saudiDate(endsAt)}. New documents can’t be issued until it is renewed. Renew it in ZATCA settings.`,
    });
  }
  return { privateKeyPem, certificate: chosen.certificate };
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
    // waiting for ZATCA: standard documents for Clearance, simplified ones for Reporting (see zatca/submission.js)
    zatca: { icv, hash: signed.hash, previousHash, xml: signed.xml, status: 'pending', channel: doc.invoiceType === 'standard' ? 'clearance' : 'reporting', signedAt: new Date(), attempts: 0 },
  };
}
