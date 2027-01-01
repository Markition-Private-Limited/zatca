import crypto from 'node:crypto';
import { Company } from '../models/Company.js';
import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { HttpError } from '../utils/http.js';
import { requireAllowedEnvironment } from './env.js';
import { generateSigningKeyPair } from './keys.js';
import { encryptSecret } from './secretBox.js';
import { ZatcaApiError, defaultZatcaClient } from './client.js';
import { buildCsr } from './csr.js';
import { FIRST_PREVIOUS_HASH, invoiceHash } from './xml.js';
import { signInvoice } from './sign.js';
import { decryptSecret } from './secretBox.js';
import { chooseSigningCertificate } from './issue.js';
import { zatcaStats } from './stats.js';
import { certificateSummary } from './expiry.js';

// The guided setup, step by step. Every step is saved, so closing the page loses nothing; the company stays in Phase 1
// and keeps invoicing until the last step finishes (only completeProduction() sets Phase 2).

export const RENEWAL_LOCK_MS = 10 * 60 * 1000;
export const OTP_VALID_MINUTES = 60; // ZATCA: a code stops working 1 hour after it was created

const MESSAGES = {
  wrong_otp: 'That code is not right. Check it on ZATCA’s portal and enter it again.',
  expired_otp: 'That code has expired (a code lasts 1 hour). Create a new one on ZATCA’s portal and enter it.',
  unavailable: 'ZATCA could not be reached. Wait a few minutes and try again.',
  not_configured: 'The connection to ZATCA is not set up on this server yet. Nothing was sent.',
  rejected: 'ZATCA did not accept the request.',
  credentials: 'ZATCA did not accept the current certificate (it may have ended or been withdrawn). Contact support.',
};

// Anything written to the log or shown must never hold a secret: cut out long coded text, PEM blocks and anything given.
export function scrub(text, secrets = []) {
  let out = String(text ?? '');
  for (const s of secrets) if (s && String(s).length >= 4) out = out.split(String(s)).join('[hidden]');
  return out
    .replace(/-----BEGIN [A-Z ]+-----[\s\S]*?-----END [A-Z ]+-----/g, '[hidden]')
    .replace(/[A-Za-z0-9+/=_-]{40,}/g, '[hidden]')
    .slice(0, 500);
}

export const wording = (err, secrets) => {
  const base = MESSAGES[err.code] || MESSAGES.rejected;
  const extra = err.code === 'rejected' && err.message ? ` ${scrub(err.message, secrets)}` : '';
  return `${base}${extra}`;
};

export const TEST_DOCUMENTS = Object.freeze([
  { key: 'standard_invoice', docType: 'invoice', invoiceType: 'standard' },
  { key: 'standard_credit_note', docType: 'credit_note', invoiceType: 'standard' },
  { key: 'standard_debit_note', docType: 'debit_note', invoiceType: 'standard' },
  { key: 'simplified_invoice', docType: 'invoice', invoiceType: 'simplified' },
  { key: 'simplified_credit_note', docType: 'credit_note', invoiceType: 'simplified' },
  { key: 'simplified_debit_note', docType: 'debit_note', invoiceType: 'simplified' },
]);

// ---- reading

// The VAT number inside the sample production certificate that ZATCA's sandbox hands out to everyone. The sandbox only
// accepts documents whose seller VAT is this number (checked on the real sandbox: any other VAT gets "certificate-permissions").
export const SANDBOX_SAMPLE_VAT = '399999999900003';

export const loadOnboarding = (companyId) => ZatcaOnboarding.findOne({ companyId });

// what the screen may see: no key, no secret, no certificate text
export async function publicStatus(company, deps = {}) {
  const ob = await ZatcaOnboarding.findOne({ companyId: company._id }).select('+privateKeyEncrypted');
  let signingWorkaround = false;
  if (ob?.status === 'connected' && ob.privateKeyEncrypted && ob.productionCertificate) {
    signingWorkaround = chooseSigningCertificate(ob, decryptSecret(ob.privateKeyEncrypted))?.workaround === true;
  }
  const client = deps.client || defaultZatcaClient;
  return {
    environment: await requireAllowedEnvironment(),
    phase: company.zatcaPhase || 1,
    connected: (company.zatcaPhase || 1) === 2 && ob?.status === 'connected',
    connectedAt: company.zatcaConnectedAt || null,
    profileComplete: company.isProfileComplete(),
    configured: client.isConfigured ? client.isConfigured() : true,
    // sandbox only: the one VAT number the sandbox accepts, and whether this company uses it
    sandboxVat: (await requireAllowedEnvironment()) === 'sandbox' ? SANDBOX_SAMPLE_VAT : null,
    vatMatchesSandbox: String(company.vatNumber || '') === SANDBOX_SAMPLE_VAT,
    companyVat: String(company.vatNumber || ''),
    signingWorkaround, // sandbox only: documents are signed with the compliance certificate (see issue.js)
    otpValidMinutes: OTP_VALID_MINUTES,
    status: ob ? ob.status : 'not_started',
    step: !ob ? 1 : { awaiting_otp: 1, compliance_certificate_received: 3, tests_passed: 4, connected: 5, failed: 1 }[ob.status],
    tests: (ob?.tests || []).map((t) => ({ key: t.key, docType: t.docType, invoiceType: t.invoiceType, status: t.status, message: t.message })),
    lastError: ob?.lastError ? { step: ob.lastError.step, code: ob.lastError.code, message: ob.lastError.message } : null,
    industry: company.industry || '',
    stats: (company.zatcaPhase || 1) === 2 ? await zatcaStats(company._id) : null,
    renewal: ob?.renewal ? { lastRenewedAt: ob.renewal.lastRenewedAt || null, lastError: ob.renewal.lastError ? { message: ob.renewal.lastError.message, at: ob.renewal.lastError.at } : null, inProgress: Boolean(ob.renewal.lockedAt && Date.now() - ob.renewal.lockedAt.getTime() < RENEWAL_LOCK_MS) } : null,
    // when the certificate the company signs with ends (read from the certificate itself), and the days left
    certificate: (company.zatcaPhase || 1) === 2 ? await certificateSummary(company._id) : null,
  };
}

// ---- step 1

export async function begin(company) {
  await requireAllowedEnvironment();
  if (!company.isProfileComplete()) {
    throw new HttpError(409, { code: 'PROFILE_INCOMPLETE', error: 'Complete the company details in Company settings first.' });
  }
  if ((company.zatcaPhase || 1) === 2) throw new HttpError(409, { code: 'ALREADY_CONNECTED', error: 'This company is already connected to ZATCA.' });
  let ob = await loadOnboarding(company._id);
  if (!ob) {
    try {
      ob = await ZatcaOnboarding.create({ companyId: company._id, environment: 'sandbox' });
    } catch (err) {
      if (err.code !== 11000) throw err;
      ob = await loadOnboarding(company._id);
    }
  }
  await Company.updateOne({ _id: company._id }, { $set: { zatcaSetupStarted: true } });
  return ob;
}

// ---- step 2

// The industry goes into the certificate request ("businessCategory"). English letters, numbers and a few signs, 2 to 100 characters.
export function industryProblem(value) {
  const v = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!v) return 'Enter your industry, for example Retail or Restaurants.';
  if (v.length < 2 || v.length > 100) return 'The industry must be 2 to 100 characters.';
  if (!/^[A-Za-z0-9 ,.&/()-]+$/.test(v)) return 'Write the industry in English letters and numbers only.';
  return '';
}

export async function submitOtp(company, otp, { client = defaultZatcaClient, buildCsr: makeCsr = buildCsr, log = () => {}, industry } = {}) {
  const code = typeof otp === 'string' ? otp.trim() : '';
  const fields = {};
  if (!code) fields.otp = 'Enter the code from ZATCA’s portal.';
  else if (!/^[0-9A-Za-z-]{4,32}$/.test(code)) fields.otp = 'A code has only letters and numbers.';
  // the industry is required before the certificate request; it can already be saved on the company from an earlier try
  const industryValue = (typeof industry === 'string' ? industry : company.industry || '').trim().replace(/\s+/g, ' ');
  const bad = industryProblem(industryValue);
  if (bad) fields.industry = bad;
  if (Object.keys(fields).length) throw new HttpError(400, { error: 'Please correct the highlighted fields.', fields });

  const ob = await begin(company);
  if (ob.status !== 'awaiting_otp') throw new HttpError(409, { code: 'WRONG_STEP', error: 'This step is already done. Continue with the next one.' });
  await log('zatca.otp_submitted', 'The one-time code was entered (not stored).');
  await Company.updateOne({ _id: company._id }, { $set: { industry: industryValue } });
  company.industry = industryValue;

  const { privateKeyPem, publicKeyPem } = generateSigningKeyPair();
  let issued;
  let csrPem;
  try {
    csrPem = await makeCsr({ company, privateKeyPem, publicKeyPem, environment: ob.environment });
    issued = await client.requestComplianceCsid({ csrPem, otp: code });
  } catch (err) {
    if (!(err instanceof ZatcaApiError)) throw err;
    const message = wording(err, [code]);
    await ZatcaOnboarding.updateOne({ _id: ob._id }, { $set: { lastError: { step: 2, code: err.code, message, at: new Date() } } });
    await log('zatca.compliance_certificate_failed', `${err.code}: ${message}`);
    throw new HttpError(err.code === 'not_configured' ? 503 : 422, { code: err.code, error: message });
  }

  const done = await ZatcaOnboarding.updateOne(
    { _id: ob._id, status: 'awaiting_otp' },
    {
      $set: {
        status: 'compliance_certificate_received',
        privateKeyEncrypted: encryptSecret(privateKeyPem),
        publicKeyPem,
        csrPem,
        complianceCertificate: issued.certificate,
        complianceSecretEncrypted: encryptSecret(issued.secret),
        complianceRequestId: String(issued.requestId),
        tests: TEST_DOCUMENTS.map((t) => ({ ...t, status: 'pending', message: '' })),
      },
      $unset: { lastError: '' },
    }
  );
  if (done.modifiedCount === 0) throw new HttpError(409, { code: 'WRONG_STEP', error: 'This step was already done.' });
  await log('zatca.compliance_certificate_received', 'Step 1 complete: the compliance certificate was received.');
}

// ---- step 3

export function sampleDocument(company, test, n, originalNumber) {
  const seller = {
    nameEn: company.legalNameEn,
    nameAr: company.legalNameAr,
    vatNumber: company.vatNumber,
    crNumber: company.crNumber,
    address: { ...company.address.toObject(), country: company.address.country || 'SA' },
  };
  const standard = test.invoiceType === 'standard';
  const buyer = standard
    ? { nameEn: 'Sample buyer', nameAr: 'مشتري تجريبي', vatNumber: '399999999800003', address: { buildingNumber: '1111', streetName: 'Sample Street', district: 'Sample District', city: 'Riyadh', postalCode: '11111', additionalNumber: '1111', country: 'SA' } }
    : { nameEn: '', nameAr: '', vatNumber: '', address: {} };
  const line = { nameEn: 'Test item', nameAr: 'صنف تجريبي', unit: 'PCE', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard', vatRate: 15, grossAmount: 100, taxableAmount: 100, vatAmount: 15, lineTotal: 115, exemptionReasonCode: '', exemptionReasonEn: '', exemptionReasonAr: '' };
  const isNote = test.docType !== 'invoice';
  return {
    number: `TEST-${n}`,
    uuid: crypto.randomUUID(),
    issuedAt: new Date(),
    docType: test.docType,
    invoiceType: test.invoiceType,
    reason: isNote ? 'Compliance test' : '',
    originalNumber: isNote ? originalNumber : '',
    seller,
    buyer,
    lines: [line],
    totals: { grossTotal: 100, totalDiscount: 0, subtotal: 100, totalVat: 15, grandTotal: 115 },
  };
}

export async function runTests(company, { client = defaultZatcaClient, log = () => {}, support = console.error } = {}) {
  const ob = await ZatcaOnboarding.findOne({ companyId: company._id }).select('+privateKeyEncrypted +complianceSecretEncrypted');
  if (!ob || ob.status !== 'compliance_certificate_received') {
    throw new HttpError(409, { code: 'WRONG_STEP', error: 'Finish the previous step first.' });
  }
  const privateKeyPem = decryptSecret(ob.privateKeyEncrypted);
  const secret = decryptSecret(ob.complianceSecretEncrypted);

  // The test documents are signed with the compliance certificate and chained to each other from 1 to 6. They are
  // never stored as invoices and never touch the company's real counter.
  let previousHash = FIRST_PREVIOUS_HASH;
  const results = [];
  for (let i = 0; i < TEST_DOCUMENTS.length; i += 1) {
    const test = TEST_DOCUMENTS[i];
    const doc = sampleDocument(company, test, i + 1, 'TEST-1');
    const signed = signInvoice(doc, { privateKeyPem, certificate: ob.complianceCertificate, icv: i + 1, previousHash });
    previousHash = signed.hash;
    let outcome;
    try {
      outcome = await client.submitComplianceInvoice({
        certificate: ob.complianceCertificate,
        secret,
        invoiceHash: signed.hash,
        uuid: doc.uuid,
        xmlBase64: Buffer.from(signed.xml, 'utf8').toString('base64'),
      });
    } catch (err) {
      if (!(err instanceof ZatcaApiError)) throw err;
      const message = wording(err, [secret]);
      await ZatcaOnboarding.updateOne({ _id: ob._id }, { $set: { lastError: { step: 3, code: err.code, message, at: new Date() } } });
      await log('zatca.tests_failed', `${err.code}: ${message}`);
      throw new HttpError(err.code === 'not_configured' ? 503 : 422, { code: err.code, error: message });
    }
    const passed = Boolean(outcome?.passed);
    results.push({ key: test.key, status: passed ? 'passed' : 'failed', message: passed ? '' : scrub((outcome?.messages || []).join(' '), [secret]) || 'ZATCA did not accept this document.' });
    if (!passed) break;
  }

  const failed = results.find((r) => r.status === 'failed');
  const tests = TEST_DOCUMENTS.map((t) => ({ ...t, ...(results.find((r) => r.key === t.key) || { status: 'pending', message: '' }) }));
  if (failed) {
    // ZATCA wants a fresh request after a failure: keep what happened so the owner can read it, and start over with a new code
    await ZatcaOnboarding.updateOne(
      { _id: ob._id },
      { $set: { tests, status: 'failed', lastError: { step: 3, code: 'test_failed', message: `A test document failed: ${failed.message} Start again from Step 1 with a new code.`, at: new Date() } } }
    );
    await log('zatca.test_failed', `${failed.key}: ${failed.message}`);
    support(`[SUPPORT] ZATCA onboarding test failed for company ${company._id}: ${failed.key}`);
    return;
  }
  await ZatcaOnboarding.updateOne({ _id: ob._id }, { $set: { tests, status: 'tests_passed' }, $unset: { lastError: '' } });
  await log('zatca.tests_passed', 'Step 2 complete: all 6 test documents passed.');
}

// ---- step 4

export async function completeProduction(company, { client = defaultZatcaClient, log = () => {}, support = console.error } = {}) {
  const ob = await ZatcaOnboarding.findOne({ companyId: company._id }).select('+complianceSecretEncrypted +privateKeyEncrypted');
  if (!ob || ob.status !== 'tests_passed') throw new HttpError(409, { code: 'WRONG_STEP', error: 'The test documents must all pass first.' });
  let issued;
  try {
    issued = await client.requestProductionCsid({
      certificate: ob.complianceCertificate,
      secret: decryptSecret(ob.complianceSecretEncrypted),
      requestId: ob.complianceRequestId,
    });
  } catch (err) {
    if (!(err instanceof ZatcaApiError)) throw err;
    const message = wording(err, []);
    await ZatcaOnboarding.updateOne({ _id: ob._id }, { $set: { lastError: { step: 4, code: err.code, message, at: new Date() } } });
    await log('zatca.production_certificate_failed', `${err.code}: ${message}`);
    throw new HttpError(err.code === 'not_configured' ? 503 : 422, { code: err.code, error: message });
  }
  // Before the company is switched: the production certificate must belong to the company's private key.
  const chosen = chooseSigningCertificate({ productionCertificate: issued.certificate, complianceCertificate: ob.complianceCertificate, environment: ob.environment }, decryptSecret(ob.privateKeyEncrypted));
  if (!chosen) {
    const message = 'ZATCA’s production certificate does not belong to this company’s signing key, so the setup was stopped. Support has been told.';
    await ZatcaOnboarding.updateOne({ _id: ob._id }, { $set: { lastError: { step: 4, code: 'key_mismatch', message, at: new Date() } } });
    await log('zatca.key_mismatch', 'The production certificate does not match the private key. The company was NOT switched to Phase 2.');
    support(`[SUPPORT] ZATCA production certificate does not match the signing key for company ${company._id} (${ob.environment})`);
    throw new HttpError(409, { code: 'key_mismatch', error: message });
  }
  if (chosen.workaround) {
    await log('zatca.key_mismatch_sandbox_workaround', 'Sandbox only: the production certificate does not match the key, so documents are signed with the compliance certificate.');
  }
  const now = new Date();
  const moved = await ZatcaOnboarding.updateOne(
    { _id: ob._id, status: 'tests_passed' },
    {
      $set: {
        status: 'connected',
        connectedAt: now,
        productionCertificate: issued.certificate,
        productionSecretEncrypted: encryptSecret(issued.secret),
        productionRequestId: String(issued.requestId),
      },
      $unset: { lastError: '' },
    }
  );
  if (moved.modifiedCount === 0) throw new HttpError(409, { code: 'WRONG_STEP', error: 'This step was already done.' });
  // the one place a company becomes Phase 2
  await Company.updateOne({ _id: company._id, zatcaPhase: { $ne: 2 } }, { $set: { zatcaPhase: 2, zatcaConnectedAt: now } });
  await log('zatca.phase_switched', 'The company was switched from Phase 1 to Phase 2.');
}

// ---- starting again (after a failure or a wrong start). Never allowed once connected.
export async function restart(company, { log = () => {} } = {}) {
  const ob = await ZatcaOnboarding.findOne({ companyId: company._id });
  if (!ob) return;
  if (ob.status === 'connected' || (company.zatcaPhase || 1) === 2) {
    throw new HttpError(409, { code: 'ALREADY_CONNECTED', error: 'This company is already connected to ZATCA.' });
  }
  await ZatcaOnboarding.deleteOne({ _id: ob._id });
  await Company.updateOne({ _id: company._id }, { $set: { zatcaSetupStarted: false } });
  await log('zatca.restarted', 'The setup was started again.');
}
