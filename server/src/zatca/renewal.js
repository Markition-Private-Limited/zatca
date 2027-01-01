import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { HttpError } from '../utils/http.js';
import { requireAllowedEnvironment } from './env.js';
import { generateSigningKeyPair } from './keys.js';
import { encryptSecret, decryptSecret } from './secretBox.js';
import { ZatcaApiError, defaultZatcaClient } from './client.js';
import { buildCsr } from './csr.js';
import { FIRST_PREVIOUS_HASH } from './xml.js';
import { signInvoice } from './sign.js';
import { chooseSigningCertificate, saudiDate } from './issue.js';
import { certificateValidity } from './x509.js';
import { forgetCertificateExpiry } from './devSwitches.js';
import { RENEWAL_LOCK_MS, TEST_DOCUMENTS, sampleDocument, scrub, wording, industryProblem } from './onboarding.js';

// Renewing the certificate a company signs with.
//
// ZATCA's guideline: renewal follows the same steps as first-time onboarding (a new one-time code, a new key and certificate
// request, the compliance tests when ZATCA asks for them); ZATCA revokes the old certificate and issues a new one; a failed
// compliance test means starting again with a new code.
//
// What is sent: PATCH /production/csids with the new code and request, signed in with the CURRENT production certificate.
//   200  the new production certificate.  (The sandbox always answers this.)
//   428  "NOT_COMPLIANT": ZATCA sends a compliance certificate, and the compliance tests must be run with it.
//        UNCONFIRMED until simulation: the documents do not say what follows. We do what onboarding does: run the six test
//        documents with the returned compliance certificate, then ask for the production certificate with the request ID
//        that came with the 428. Only if the 428 had no request ID, we send the same PATCH again.
//
// Until the new certificate is in place nothing about the company changes: the new key and certificates are held in memory,
// checked, and only then stored in one step. The old key and certificate keep signing right up to that step. Counters,
// numbers and the chain live with the documents, not with the certificate, so they go on unchanged.
// A failure changes nothing, tells the owner why, and alerts support.

const codeProblem = (otp) => {
  const code = typeof otp === 'string' ? otp.trim() : '';
  if (!code) return 'Enter the code from ZATCA’s portal.';
  if (!/^[0-9A-Za-z-]{4,32}$/.test(code)) return 'A code has only letters and numbers.';
  return '';
};

export async function renewCertificate(company, otp, { client = defaultZatcaClient, log = () => {}, support = console.error, buildCsr: makeCsr = buildCsr } = {}) {
  await requireAllowedEnvironment();
  const bad = codeProblem(otp);
  if (bad) throw new HttpError(400, { error: 'Please correct the highlighted fields.', fields: { otp: bad } });
  const code = otp.trim();
  const industryBad = industryProblem(company.industry || '');
  if (industryBad) throw new HttpError(409, { code: 'PROFILE_INCOMPLETE', error: 'Company settings need the industry before the certificate can be renewed. Open ZATCA settings to add it.' });

  // one renewal at a time (a lock that clears itself after 10 minutes)
  const lockedAt = new Date();
  const claim = await ZatcaOnboarding.findOneAndUpdate(
    { companyId: company._id, status: 'connected', $or: [{ 'renewal.lockedAt': { $exists: false } }, { 'renewal.lockedAt': { $lt: new Date(Date.now() - RENEWAL_LOCK_MS) } }] },
    { $set: { 'renewal.lockedAt': lockedAt } },
    { new: true }
  ).select('+privateKeyEncrypted +productionSecretEncrypted +complianceSecretEncrypted');
  if (!claim) {
    const ob = await ZatcaOnboarding.findOne({ companyId: company._id });
    if (!ob || ob.status !== 'connected') throw new HttpError(409, { code: 'NOT_CONNECTED', error: 'This company is not connected to ZATCA yet.' });
    throw new HttpError(409, { code: 'RENEWAL_RUNNING', error: 'A renewal is already running. Wait a few minutes.' });
  }
  const ob = claim;
  const secrets = [code];
  const unlock = (extra = {}) => ZatcaOnboarding.updateOne({ _id: ob._id }, { $unset: { 'renewal.lockedAt': '' }, ...extra });
  const fail = async (step, errCode, message, { alert = true } = {}) => {
    await unlock({ $set: { 'renewal.lastError': { step, code: errCode, message, at: new Date() } } });
    await log('zatca.renewal_failed', `${step}: ${errCode}. The current certificate stays in use.`);
    if (alert) support(`[SUPPORT] ZATCA certificate renewal failed for company ${company._id} (${step}: ${errCode})`);
    throw new HttpError(errCode === 'not_configured' ? 503 : 422, { code: errCode, error: message });
  };
  const viaZatca = async (step, fn) => {
    try {
      return await fn();
    } catch (err) {
      if (!(err instanceof ZatcaApiError)) {
        await unlock();
        throw err;
      }
      // a wrong or expired code is the owner's to fix: no alert to support
      return fail(step, err.code, wording(err, secrets), { alert: !['wrong_otp', 'expired_otp', 'unavailable'].includes(err.code) });
    }
  };

  try {
    await log('zatca.renewal_started', 'Certificate renewal started (the one-time code is not stored).');
    const { privateKeyPem, publicKeyPem } = generateSigningKeyPair();
    const csrPem = await makeCsr({ company, privateKeyPem, publicKeyPem, environment: ob.environment });
    const current = { certificate: ob.productionCertificate, secret: decryptSecret(ob.productionSecretEncrypted) };
    secrets.push(current.secret);

    let answer = await viaZatca('request', () => client.renewProductionCsid({ csrPem, otp: code, ...current }));
    let production = null; // { certificate, secret, requestId }
    let compliance = null; // a compliance certificate made from the NEW key: { certificate, secret, requestId }

    if (answer.kind === 'not_compliant') {
      // UNCONFIRMED path (see the top of this file)
      compliance = { certificate: answer.complianceCertificate, secret: answer.complianceSecret, requestId: answer.requestId };
      secrets.push(compliance.secret);
      await log('zatca.renewal_compliance_required', 'ZATCA asked for the compliance tests before it issues the new certificate.');
      let previousHash = FIRST_PREVIOUS_HASH;
      for (let i = 0; i < TEST_DOCUMENTS.length; i += 1) {
        const test = TEST_DOCUMENTS[i];
        const doc = sampleDocument(company, test, i + 1, 'TEST-1');
        const signed = signInvoice(doc, { privateKeyPem, certificate: compliance.certificate, icv: i + 1, previousHash });
        previousHash = signed.hash;
        const outcome = await viaZatca('tests', () => client.submitComplianceInvoice({
          certificate: compliance.certificate,
          secret: compliance.secret,
          invoiceHash: signed.hash,
          uuid: doc.uuid,
          xmlBase64: Buffer.from(signed.xml, 'utf8').toString('base64'),
        }));
        if (!outcome?.passed) {
          const why = scrub((outcome?.messages || []).join(' '), secrets) || 'ZATCA did not accept this document.';
          return fail('tests', 'test_failed', `A test document failed: ${why} The current certificate stays in use. Start again with a new code.`);
        }
      }
      await log('zatca.renewal_tests_passed', 'All 6 compliance test documents passed.');
      if (compliance.requestId) {
        production = await viaZatca('production', () => client.requestProductionCsid({ certificate: compliance.certificate, secret: compliance.secret, requestId: compliance.requestId }));
      } else {
        // no request ID came with the 428: send the same request again
        const again = await viaZatca('production', () => client.renewProductionCsid({ csrPem, otp: code, ...current }));
        if (again.kind !== 'issued') return fail('production', 'rejected', 'ZATCA still asked for compliance checks after the tests passed. The current certificate stays in use.');
        production = again;
      }
    } else {
      production = answer;
    }
    secrets.push(production.secret);

    // Sandbox only: the sandbox's new production certificate is the fixed sample again, so the new key needs its own
    // compliance certificate for the sandbox workaround (documents are signed with it). The sandbox's test code can be used again.
    if (ob.environment === 'sandbox' && !compliance) {
      const c = await viaZatca('compliance', () => client.requestComplianceCsid({ csrPem, otp: code }));
      compliance = { certificate: c.certificate, secret: c.secret, requestId: c.requestId };
      secrets.push(compliance.secret);
    }

    // the new certificate must belong to the new key (the same check as the setup), before anything is switched
    const chosen = chooseSigningCertificate({ productionCertificate: production.certificate, complianceCertificate: compliance?.certificate, environment: ob.environment }, privateKeyPem);
    if (!chosen) {
      return fail('check', 'key_mismatch', 'ZATCA’s new certificate does not belong to the new signing key, so nothing was changed here. Support has been told. ZATCA may already have retired the old certificate.');
    }

    // the one step that switches over
    const endsAt = certificateValidity(chosen.certificate).validTo;
    const switched = await ZatcaOnboarding.updateOne(
      { _id: ob._id, status: 'connected' },
      {
        $set: {
          privateKeyEncrypted: encryptSecret(privateKeyPem),
          publicKeyPem,
          csrPem,
          productionCertificate: production.certificate,
          productionSecretEncrypted: encryptSecret(production.secret),
          productionRequestId: String(production.requestId || ''),
          ...(compliance ? { complianceCertificate: compliance.certificate, complianceSecretEncrypted: encryptSecret(compliance.secret), complianceRequestId: String(compliance.requestId || '') } : {}),
          'renewal.lastRenewedAt': new Date(),
        },
        $unset: { 'renewal.lastError': '', 'renewal.lockedAt': '' },
      }
    );
    forgetCertificateExpiry(company._id);
    if (switched.modifiedCount === 0) return fail('store', 'not_stored', 'The new certificate could not be stored. Contact support.');
    await log('zatca.renewal_completed', `The certificate was renewed. The new one ends on ${saudiDate(endsAt)}${chosen.workaround ? ' (sandbox: signed with the compliance certificate)' : ''}.`);
  } catch (err) {
    if (!(err instanceof HttpError)) await unlock();
    throw err;
  }
}
