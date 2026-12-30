import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { signInvoice } from './sign.js';
import { invoiceHash, parseXml, FIRST_PREVIOUS_HASH } from './xml.js';
import { decodePhase2Qr } from './qr.js';
import { certificateInfo } from './x509.js';
import { encryptSecret, decryptSecret } from './secretBox.js';
import { generateSigningKeyPair } from './keys.js';
import { makeTestMaterial, opensslAvailable, sampleDoc } from './testCertificate.js';

describe('Signed invoice XML and Phase 2 QR', { skip: !opensslAvailable() && 'OpenSSL is needed to make a test certificate' }, () => {
  let material;
  before(() => {
    material = makeTestMaterial();
  });

  it('the stored hash is what anyone gets by removing the three blocks and hashing the rest', () => {
    const s = signInvoice(sampleDoc(), { ...material, icv: 1, previousHash: FIRST_PREVIOUS_HASH });
    assert.equal(invoiceHash(s.xml), s.hash);
  });

  it('the signature checks out against the certificate, and tag 7 of the QR is the same signature', () => {
    const doc = sampleDoc();
    const s = signInvoice(doc, { ...material, icv: 1, previousHash: FIRST_PREVIOUS_HASH });
    const cert = certificateInfo(material.certificate);
    const publicKey = crypto.createPublicKey({ key: cert.publicKeyDer, format: 'der', type: 'spki' });
    const hashBytes = Buffer.from(s.hash, 'base64');
    assert.equal(crypto.verify('sha256', hashBytes, publicKey, Buffer.from(s.signature, 'base64')), true);
    const qr = decodePhase2Qr(s.qr);
    assert.equal(qr[1].toString('utf8'), 'ذا فودرز');
    assert.equal(qr[2].toString('utf8'), '399999999900003');
    assert.equal(qr[3].toString('utf8'), '2026-12-29T10:15:30');
    assert.equal(qr[4].toString('utf8'), '103.50');
    assert.equal(qr[5].toString('utf8'), '13.50');
    assert.equal(qr[6].toString('utf8'), s.hash);
    assert.equal(qr[7].toString('utf8'), s.signature);
    assert.deepEqual(qr[8], cert.publicKeyDer);
    assert.deepEqual(qr[9], cert.signatureBytes, 'simplified: the certificate signature is tag 9');
  });

  it('a standard invoice has no tag 9; a tampered amount no longer matches the hash', () => {
    const s = signInvoice(sampleDoc({ invoiceType: 'standard' }), { ...material, icv: 3, previousHash: 'abc=' });
    assert.equal(decodePhase2Qr(s.qr)[9], undefined);
    assert.notEqual(invoiceHash(s.xml.replace(/<cbc:PayableAmount currencyID="SAR">103.50/, '<cbc:PayableAmount currencyID="SAR">999.99')), s.hash);
  });

  it('is well-formed, carries the counter, previous hash, UUID, type code and the right escapes', () => {
    const s = signInvoice(sampleDoc({ docType: 'credit_note', reason: 'Returned & refunded', originalNumber: 'INV-000001' }), { ...material, icv: 7, previousHash: 'PREV=' });
    const dom = parseXml(s.xml);
    assert.equal(dom.getElementsByTagName('parsererror').length, 0);
    assert.match(s.xml, /<cbc:InvoiceTypeCode name="0200000">381<\/cbc:InvoiceTypeCode>/);
    assert.match(s.xml, /<cbc:ID>ICV<\/cbc:ID>\s*<cbc:UUID>7<\/cbc:UUID>/);
    assert.match(s.xml, />PREV=<\/cbc:EmbeddedDocumentBinaryObject>/);
    assert.match(s.xml, /<cbc:UUID>8e6000cf-1a98-4174-b3e7-b5d5954bc10d<\/cbc:UUID>/);
    assert.match(s.xml, /Returned &amp; refunded/);
    assert.match(s.xml, /King Fahd Road &amp; Co/);
    assert.match(s.xml, /<cbc:ID>INV-000001<\/cbc:ID>\s*<\/cac:InvoiceDocumentReference>/);
    assert.match(s.xml, /<cbc:IssueDate>2026-12-29<\/cbc:IssueDate>\s*<cbc:IssueTime>10:15:30<\/cbc:IssueTime>/);
  });

  it('a standard invoice has the supply date; a simplified one does not', () => {
    const std = signInvoice(sampleDoc({ invoiceType: 'standard' }), { ...material, icv: 1, previousHash: FIRST_PREVIOUS_HASH });
    const simp = signInvoice(sampleDoc(), { ...material, icv: 1, previousHash: FIRST_PREVIOUS_HASH });
    assert.match(std.xml, /<cbc:ActualDeliveryDate>2026-12-29/);
    assert.doesNotMatch(simp.xml, /ActualDeliveryDate/);
  });
});

describe('Secrets', () => {
  it('encrypts and decrypts, never stores the text readable, and refuses a changed value', () => {
    const { privateKeyPem } = generateSigningKeyPair();
    const stored = encryptSecret(privateKeyPem);
    assert.ok(!stored.includes('PRIVATE KEY'));
    assert.ok(!stored.includes(privateKeyPem.split('\n')[1]));
    assert.equal(decryptSecret(stored), privateKeyPem);
    assert.notEqual(encryptSecret(privateKeyPem), stored, 'a new random value each time');
    const parts = stored.split('.');
    parts[3] = Buffer.from('tampered').toString('base64');
    assert.throws(() => decryptSecret(parts.join('.')));
  });
});

describe('Line to ZATCA (stand-in network)', () => {
  it('sends the calls the way the API descriptions show, and maps the answers', async () => {
    const { createZatcaClient, ZatcaApiError } = await import('./client.js');
    const seen = [];
    const answers = [
      { status: 200, body: { requestID: 1234567890123, dispositionMessage: 'ISSUED', binarySecurityToken: Buffer.from('CERTBASE64').toString('base64'), secret: 'S3CRET' } },
      { status: 400, body: { errors: [{ code: 'Invalid-OTP', message: 'The provided OTP is invalid' }] } },
      { status: 400, body: { errors: [{ code: 'Invalid-OTP', message: 'The OTP has expired' }] } },
      { status: 200, body: { validationResults: { status: 'PASS', errorMessages: [], warningMessages: [] }, reportingStatus: 'REPORTED' } },
      { status: 400, body: { validationResults: { status: 'ERROR', errorMessages: [{ code: 'BR-KSA-37', message: 'bad building number' }] } } },
      { status: 200, body: { requestID: 99, binarySecurityToken: Buffer.from('PRODCERT').toString('base64'), secret: 'P' } },
      { status: 500, body: { code: 'Invalid-Request' } },
    ];
    const fetchImpl = async (url, opts) => {
      seen.push({ url, opts });
      const a = answers.shift();
      return { ok: a.status < 400, status: a.status, text: async () => JSON.stringify(a.body) };
    };
    const c = createZatcaClient({ baseUrl: 'https://example.test/base', fetchImpl });
    const cert = await c.requestComplianceCsid({ csrPem: '-----BEGIN CERTIFICATE REQUEST-----\nAA\n-----END CERTIFICATE REQUEST-----', otp: '123345' });
    assert.deepEqual(cert, { certificate: 'CERTBASE64', secret: 'S3CRET', requestId: '1234567890123' });
    assert.equal(seen[0].url, 'https://example.test/base/compliance');
    assert.equal(seen[0].opts.headers.OTP, '123345');
    assert.equal(seen[0].opts.headers['Accept-Version'], 'V2');
    assert.equal(JSON.parse(seen[0].opts.body).csr, Buffer.from('-----BEGIN CERTIFICATE REQUEST-----\nAA\n-----END CERTIFICATE REQUEST-----').toString('base64'));
    await assert.rejects(() => c.requestComplianceCsid({ csrPem: 'x', otp: '1' }), (e) => e instanceof ZatcaApiError && e.code === 'wrong_otp');
    await assert.rejects(() => c.requestComplianceCsid({ csrPem: 'x', otp: '1' }), (e) => e.code === 'expired_otp');
    const ok = await c.submitComplianceInvoice({ certificate: 'CERTBASE64', secret: 'S3CRET', invoiceHash: 'h', uuid: 'u', xmlBase64: 'eA==' });
    assert.equal(ok.passed, true);
    const auth = seen[3].opts.headers.Authorization;
    assert.equal(Buffer.from(auth.replace('Basic ', ''), 'base64').toString(), `${Buffer.from('CERTBASE64').toString('base64')}:S3CRET`);
    assert.deepEqual(JSON.parse(seen[3].opts.body), { invoiceHash: 'h', uuid: 'u', invoice: 'eA==' });
    const bad = await c.submitComplianceInvoice({ certificate: 'C', secret: 'S', invoiceHash: 'h', uuid: 'u', xmlBase64: 'eA==' });
    assert.equal(bad.passed, false);
    assert.match(bad.messages[0], /BR-KSA-37/);
    const prod = await c.requestProductionCsid({ certificate: 'C', secret: 'S', requestId: 1234567890123 });
    assert.equal(prod.certificate, 'PRODCERT');
    assert.deepEqual(JSON.parse(seen[5].opts.body), { compliance_request_id: '1234567890123' });
    await assert.rejects(() => c.requestProductionCsid({ certificate: 'C', secret: 'S', requestId: 1 }), (e) => e.code === 'unavailable');
  });

  it('builds a CSR in the layout ZATCA’s SDK makes (needs OpenSSL)', async (t) => {
    if (!opensslAvailable()) return t.skip('OpenSSL is needed');
    const { buildCsr } = await import('./csr.js');
    const { spawnSync } = await import('node:child_process');
    const { privateKeyPem } = generateSigningKeyPair();
    const pem = buildCsr({ company: { crNumber: '1010010000', vatNumber: '399999999900003', legalNameEn: 'Test Co', address: { streetName: 'Main St', city: 'Riyadh' } }, privateKeyPem });
    const r = spawnSync('openssl', ['req', '-noout', '-text'], { input: pem, encoding: 'utf8' });
    assert.match(r.stdout, /ASN1 OID: secp256k1/);
    assert.match(r.stdout, /TSTZATCA-Code-Signing/);
    assert.match(r.stdout, /UID=399999999900003\/title=1100/);
    assert.match(r.stdout, /ecdsa-with-SHA256/);
  });
});

describe('Certificate and key match', { skip: !opensslAvailable() && 'OpenSSL is needed' }, () => {
  it('says yes for the key a certificate was made for, and no for any other key', async () => {
    const { certificateMatchesKey } = await import('./x509.js');
    const a = makeTestMaterial('A');
    const b = makeTestMaterial('B');
    assert.equal(certificateMatchesKey(a.certificate, a.privateKeyPem), true);
    assert.equal(certificateMatchesKey(a.certificate, b.privateKeyPem), false);
    assert.equal(certificateMatchesKey(b.certificate, a.privateKeyPem), false);
  });

  it('chooses the production certificate when it matches, the compliance one in the sandbox only when it does not', async () => {
    const { chooseSigningCertificate } = await import('./issue.js');
    const ours = makeTestMaterial('OURS');
    const other = makeTestMaterial('OTHER');
    const compliance = ours.certificate; // made for our key
    const sandbox = { environment: 'sandbox', complianceCertificate: compliance };
    assert.deepEqual(chooseSigningCertificate({ ...sandbox, productionCertificate: ours.certificate }, ours.privateKeyPem), { certificate: ours.certificate, workaround: false });
    assert.deepEqual(chooseSigningCertificate({ ...sandbox, productionCertificate: other.certificate }, ours.privateKeyPem), { certificate: compliance, workaround: true });
    for (const environment of ['simulation', 'production']) {
      assert.equal(chooseSigningCertificate({ environment, complianceCertificate: compliance, productionCertificate: other.certificate }, ours.privateKeyPem), null);
    }
    assert.equal(chooseSigningCertificate({ ...sandbox, complianceCertificate: other.certificate, productionCertificate: other.certificate }, ours.privateKeyPem), null);
  });
});

describe('Certificate request without OpenSSL', { skip: !opensslAvailable() && 'OpenSSL is needed to compare' }, () => {
  it('writes the same signed part as the OpenSSL way, and a signature OpenSSL accepts', async () => {
    const { buildCsr, buildCsrWithOpenssl } = await import('./csr.js');
    const { spawnSync } = await import('node:child_process');
    const { privateKeyPem } = generateSigningKeyPair();
    const company = { crNumber: '1010010000', vatNumber: '399999999900003', legalNameEn: 'Test Co & Sons', address: { streetName: 'Main St', city: 'Riyadh' } };
    const der = (p) => Buffer.from(p.replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, ''), 'base64');
    const signedPart = (d) => {
      let o = 1; o += d[o] & 0x80 ? 1 + (d[o] & 0x7f) : 1;
      let l = d[o + 1]; let h = 2;
      if (l & 0x80) { const n = l & 0x7f; l = 0; for (let i = 0; i < n; i += 1) l = l * 256 + d[o + 2 + i]; h = 2 + n; }
      return d.subarray(o, o + h + l);
    };
    const mine = buildCsr({ company, privateKeyPem, unitId: 'unit-1' });
    const theirs = buildCsrWithOpenssl({ company, privateKeyPem, unitId: 'unit-1' });
    assert.ok(signedPart(der(mine)).equals(signedPart(der(theirs))));
    const v = spawnSync('openssl', ['req', '-verify', '-noout'], { input: mine, encoding: 'utf8' });
    assert.match(`${v.stdout}${v.stderr}`, /verify OK/);
  });
});
