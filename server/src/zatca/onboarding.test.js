// Integration tests for the ZATCA Phase 2 setup and for issuing after the switch. They need MongoDB (TEST_MONGO_URI) and
// OpenSSL (for a throw-away test certificate). ZATCA itself is replaced by a stand-in: no live call is made.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { ZatcaApiError } from './client.js';
import { buildCsr } from './csr.js';
import { issueFromCsr, makeTestMaterial, opensslAvailable } from './testCertificate.js';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = (!BASE_URI && 'TEST_MONGO_URI is not set') || (!opensslAvailable() && 'OpenSSL is needed');
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_zatca$2') : '';
const OTP = 'ZX9-OTP-4417';

describe('ZATCA Phase 2 setup and signing', { skip }, () => {
  let server, base, M, fake;
  const A = {};
  const B = {};
  const calls = [];

  async function call(method, path, who, body) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null), text: '' };
  }
  const line = () => ({ nameEn: 'Consulting', nameAr: 'استشارات', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard' });
  const issue = (who, extra = {}) => call('POST', '/api/invoices', who, { invoiceType: 'simplified', lines: [line()], issue: true, ...extra });

  before(async () => {
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('../app.js');
    const { User } = await import('../models/User.js');
    const { Company } = await import('../models/Company.js');
    const { Invoice } = await import('../models/Invoice.js');
    const { AuditLog } = await import('../models/AuditLog.js');
    const { ZatcaOnboarding } = await import('../models/ZatcaOnboarding.js');
    const { signAuthToken } = await import('../utils/tokens.js');
    M = { User, Company, Invoice, AuditLog, ZatcaOnboarding };
    await Invoice.init();

    // the stand-in for ZATCA: it accepts one code, can be told to expire it or to fail a document
    const cert = makeTestMaterial('STAND-IN-CA');
    fake = { failDoc: null, otpMode: 'ok', prod: 'mismatch' }; // prod: 'match' = ZATCA's production certificate belongs to our key
    let lastCsr = '';
    const client = {
      async requestComplianceCsid({ csrPem, otp }) {
        calls.push(['compliance', otp]);
        if (fake.otpMode === 'expired') throw new ZatcaApiError('expired_otp', 'expired');
        if (otp !== OTP) throw new ZatcaApiError('wrong_otp', 'bad');
        lastCsr = csrPem;
        return { certificate: issueFromCsr(csrPem, cert), secret: 'compliance-secret-value-123', requestId: '1001' };
      },
      async submitComplianceInvoice({ xmlBase64 }) {
        calls.push(['test']);
        const n = calls.filter((c) => c[0] === 'test').length;
        if (fake.failDoc === n) return { passed: false, messages: ['BR-KSA-XX: the stand-in says no'] };
        assert.ok(Buffer.from(xmlBase64, 'base64').toString().includes('<Invoice'));
        return { passed: true, messages: [] };
      },
      async requestProductionCsid() {
        calls.push(['production']);
        // like the real sandbox: a fixed certificate that is not made from our key (or, in 'match' mode, one that is)
        return { certificate: fake.prod === 'match' ? issueFromCsr(lastCsr, cert) : cert.certificate, secret: 'production-secret-value-456', requestId: '2002' };
      },
    };
    server = createApp({ zatca: { client, buildCsr, autoSend: false } }).listen(0);
    base = `http://127.0.0.1:${server.address().port}`;

    for (const [who, email] of [[A, 'owner-a@example.com'], [B, 'owner-b@example.com']]) {
      const res = await call('POST', '/api/auth/signup', null, { email, mobile: '0500000001', password: 'password123' });
      assert.equal(res.status, 201);
      who.owner = await User.findOne({ email });
    }
    A.cashier = await User.create({ email: 'cashier-a@example.com', mobile: '0500000002', passwordHash: await User.hashPassword('password123'), companyId: A.owner.companyId, role: 'cashier', status: 'active' });
    for (const who of [A.owner, A.cashier, B.owner]) who.token = signAuthToken(who);
    A.profileLater = {
      legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber: '300000000000003', crNumber: '1010000000',
      address: { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' },
    };
    // company B is completed now and stays on Phase 1
    const b = await call('PUT', '/api/company', B.owner, { ...A.profileLater, legalNameEn: 'Other Co', vatNumber: '399999999999993' });
    assert.equal(b.status, 200, JSON.stringify(b.body));
  });

  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('is for the owner only, and needs a sign-in', async () => {
    assert.equal((await call('GET', '/api/zatca/phase2', null)).status, 401);
    assert.equal((await call('GET', '/api/zatca/phase2', A.cashier)).status, 403);
    assert.equal((await call('POST', '/api/zatca/phase2/otp', A.cashier, { otp: OTP, industry: 'Retail' })).status, 403);
  });

  it('starts on the sandbox in Phase 1, and sends an incomplete company to Company settings first', async () => {
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.equal(s.status, 200);
    assert.equal(s.body.environment, 'sandbox');
    assert.equal(s.body.phase, 1);
    assert.equal(s.body.profileComplete, false);
    assert.equal(s.body.connected, false);
    const r = await call('POST', '/api/zatca/phase2/start', A.owner);
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'PROFILE_INCOMPLETE');
    const c = await call('PUT', '/api/company', A.owner, A.profileLater);
    assert.equal(c.status, 200, JSON.stringify(c.body));
  });

  it('refuses any environment other than the sandbox', async () => {
    await M.Company.db.collection('platformsettings').updateOne({ key: 'zatcaEnvironment' }, { $set: { value: 'production' } });
    const r = await call('POST', '/api/zatca/phase2/start', A.owner);
    assert.equal(r.status, 409);
    assert.equal(r.body.code, 'ENVIRONMENT_NOT_ALLOWED');
    assert.equal(calls.length, 0, 'nothing was sent');
    await M.Company.db.collection('platformsettings').updateOne({ key: 'zatcaEnvironment' }, { $set: { value: 'sandbox' } });
  });

  it('asks for a new code when the code is wrong or has expired, and keeps no trace of the code', async () => {
    const bad = await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: 'WRONG1', industry: 'Retail' });
    assert.equal(bad.status, 422);
    assert.equal(bad.body.code, 'wrong_otp');
    assert.match(bad.body.error, /not right/);
    fake.otpMode = 'expired';
    const old = await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: OTP, industry: 'Retail' });
    assert.equal(old.body.code, 'expired_otp');
    assert.match(old.body.error, /new one/);
    fake.otpMode = 'ok';
    assert.equal((await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: '', industry: 'Retail' })).status, 400);
    const ob = await M.ZatcaOnboarding.findOne({ companyId: A.owner.companyId });
    assert.equal(ob.status, 'awaiting_otp');
    assert.equal((await call('GET', '/api/zatca/phase2', A.owner)).body.phase, 1);
  });

  it('cannot skip steps, and the company stays in Phase 1 until the end', async () => {
    assert.equal((await call('POST', '/api/zatca/phase2/tests', A.owner)).status, 409);
    assert.equal((await call('POST', '/api/zatca/phase2/finish', A.owner)).status, 409);
    const inv = await issue(A.owner);
    assert.equal(inv.status, 201);
    assert.equal(inv.body.invoice.zatca, undefined, 'still Phase 1');
  });

  it('step 1: with the right code the certificate is received, and the answer holds no secret', async () => {
    const r = await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: OTP, industry: 'Retail' });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.status, 'compliance_certificate_received');
    assert.equal(r.body.tests.length, 6);
    const text = JSON.stringify(r.body);
    for (const bad of [OTP, 'secret', 'PRIVATE', 'MII', 'privateKey', 'csr']) assert.ok(!text.toLowerCase().includes(bad.toLowerCase()), `answer mentions ${bad}`);
    assert.equal((await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: OTP, industry: 'Retail' })).status, 409, 'not twice');
  });

  it('step 2: a failed test document stops everything, shows ZATCA’s reason and needs a new start', async () => {
    fake.failDoc = 4;
    calls.length = 0;
    const r = await call('POST', '/api/zatca/phase2/tests', A.owner);
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'failed');
    assert.deepEqual(r.body.tests.map((t) => t.status), ['passed', 'passed', 'passed', 'failed', 'pending', 'pending']);
    assert.match(r.body.tests[3].message, /stand-in says no/);
    assert.match(r.body.lastError.message, /new code/);
    assert.equal(r.body.phase, 1);
    assert.equal((await call('POST', '/api/zatca/phase2/finish', A.owner)).status, 409);
    const again = await call('POST', '/api/zatca/phase2/restart', A.owner);
    assert.equal(again.body.status, 'not_started');
    fake.failDoc = null;
  });

  it('runs all 6 documents (standard and simplified invoice, credit and debit note) and then connects', async () => {
    assert.equal((await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: OTP, industry: 'Retail' })).status, 200);
    calls.length = 0;
    const t = await call('POST', '/api/zatca/phase2/tests', A.owner);
    assert.equal(t.body.status, 'tests_passed');
    assert.equal(calls.filter((c) => c[0] === 'test').length, 6);
    assert.deepEqual(t.body.tests.map((x) => `${x.invoiceType}:${x.docType}`).sort(), [
      'simplified:credit_note', 'simplified:debit_note', 'simplified:invoice', 'standard:credit_note', 'standard:debit_note', 'standard:invoice',
    ]);
    assert.ok(t.body.tests.every((x) => x.status === 'passed'));
    assert.equal(t.body.phase, 1, 'not yet');
    const f = await call('POST', '/api/zatca/phase2/finish', A.owner);
    assert.equal(f.status, 200, JSON.stringify(f.body));
    assert.equal(f.body.phase, 2);
    assert.equal(f.body.connected, true);
    assert.ok(f.body.connectedAt);
    assert.equal((await call('POST', '/api/zatca/phase2/restart', A.owner)).status, 409, 'no going back by accident');
  });

  it('after the switch every document is signed, with consecutive counters and an unbroken hash chain', async () => {
    const { decodePhase2Qr } = await import('./qr.js');
    const { invoiceHash, FIRST_PREVIOUS_HASH } = await import('./xml.js');
    const made = [];
    for (let i = 0; i < 3; i += 1) {
      const r = await issue(A.owner);
      assert.equal(r.status, 201, JSON.stringify(r.body));
      made.push(r.body.invoice);
    }
    const note = await call('POST', `/api/invoices/${made[0]._id || made[0].id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line()] });
    assert.equal(note.status, 201, JSON.stringify(note.body));
    const docs = await M.Invoice.find({ companyId: A.owner.companyId, 'zatca.icv': { $exists: true } }).sort({ 'zatca.icv': 1 });
    assert.deepEqual(docs.map((d) => d.zatca.icv), [1, 2, 3, 4]);
    assert.equal(docs[0].zatca.previousHash, FIRST_PREVIOUS_HASH);
    for (let i = 1; i < docs.length; i += 1) assert.equal(docs[i].zatca.previousHash, docs[i - 1].zatca.hash);
    for (const d of docs) {
      assert.equal(invoiceHash(d.zatca.xml), d.zatca.hash);
      assert.equal(d.zatca.status, 'pending');
      assert.equal(decodePhase2Qr(d.qr)[6].toString('utf8'), d.zatca.hash);
    }
    const detail = await call('GET', `/api/invoices/${docs[0]._id}`, A.owner);
    assert.ok(!JSON.stringify(detail.body).includes('<Invoice'), 'the XML is not sent to the screen');
  });

  it('two documents issued at the same moment get different, consecutive counters and a correct chain', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => issue(A.owner)));
    assert.ok(results.every((r) => r.status === 201), JSON.stringify(results.map((r) => r.status)));
    const docs = await M.Invoice.find({ companyId: A.owner.companyId, 'zatca.icv': { $exists: true } }).sort({ 'zatca.icv': 1 });
    assert.deepEqual(docs.map((d) => d.zatca.icv), Array.from({ length: docs.length }, (_, i) => i + 1));
    for (let i = 1; i < docs.length; i += 1) assert.equal(docs[i].zatca.previousHash, docs[i - 1].zatca.hash);
    assert.equal(new Set(docs.map((d) => d.sequence)).size, docs.length);
  });

  it('company B is untouched: still Phase 1, own setup, and no way to reach A’s', async () => {
    const s = await call('GET', '/api/zatca/phase2', B.owner);
    assert.equal(s.body.phase, 1);
    assert.equal(s.body.status, 'not_started');
    assert.equal((await call('POST', '/api/zatca/phase2/tests', B.owner)).status, 409);
    const inv = await issue(B.owner);
    assert.equal(inv.status, 201);
    const stored = await M.Invoice.findById(inv.body.invoice._id || inv.body.invoice.id);
    assert.equal(stored.zatca, undefined);
    assert.ok(stored.qr);
    assert.equal(await M.ZatcaOnboarding.countDocuments({ companyId: B.owner.companyId }), 0);
  });

  it('keeps every secret out of the database in readable form and out of the audit log', async () => {
    const raw = await M.ZatcaOnboarding.collection.findOne({ companyId: A.owner.companyId });
    const dump = JSON.stringify(raw);
    for (const bad of ['PRIVATE KEY', 'compliance-secret-value-123', 'production-secret-value-456', OTP]) assert.ok(!dump.includes(bad), `database holds ${bad}`);
    assert.ok(raw.privateKeyEncrypted.startsWith('v1.'));
    const logs = await M.AuditLog.find({ companyId: A.owner.companyId }).lean();
    const text = JSON.stringify(logs);
    for (const bad of ['PRIVATE KEY', 'secret-value', OTP, 'MIIB']) assert.ok(!text.includes(bad), `audit log holds ${bad}`);
    const actions = logs.map((l) => l.action);
    for (const a of ['zatca.otp_submitted', 'zatca.compliance_certificate_received', 'zatca.tests_passed', 'zatca.phase_switched', 'zatca.test_failed']) {
      assert.ok(actions.includes(a), `${a} not logged`);
    }
  });

  // ---- the key-match check
  const wizard = async (who) => {
    assert.equal((await call('POST', '/api/zatca/phase2/otp', who, { otp: OTP, industry: 'Retail' })).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/tests', who)).body.status, 'tests_passed');
  };
  const completeProfile = async (who, vat) => assert.equal((await call('PUT', '/api/company', who, { ...A.profileLater, vatNumber: vat })).status, 200);

  it('sandbox: a production certificate that is not ours is logged and the compliance certificate signs (sandbox-only workaround)', async () => {
    const { certificateInfo } = await import('./x509.js');
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.equal(s.body.signingWorkaround, true);
    // the sandbox box on the settings screen: the one VAT number the sandbox accepts, and whether this company uses it
    assert.equal(s.body.sandboxVat, '399999999900003');
    assert.equal(s.body.vatMatchesSandbox, s.body.companyVat === '399999999900003');
    const ob = await M.ZatcaOnboarding.findOne({ companyId: A.owner.companyId });
    const doc = await M.Invoice.findOne({ companyId: A.owner.companyId, 'zatca.icv': 1 });
    const used = /<ds:X509Certificate>([^<]+)</.exec(doc.zatca.xml)[1];
    assert.equal(used, ob.complianceCertificate);
    assert.notEqual(used, ob.productionCertificate);
    assert.ok(certificateInfo(used));
    const log = await M.AuditLog.findOne({ companyId: A.owner.companyId, action: 'zatca.key_mismatch_sandbox_workaround' });
    assert.ok(log);
  });

  it('a production certificate that is ours signs as normal, with no workaround', async () => {
    const C = { owner: B.owner };
    // company B (still Phase 1) goes through the wizard with a matching production certificate
    fake.prod = 'match';
    await completeProfile(B.owner, '399999999999993');
    await wizard(B.owner);
    const f = await call('POST', '/api/zatca/phase2/finish', B.owner);
    assert.equal(f.status, 200, JSON.stringify(f.body));
    assert.equal(f.body.signingWorkaround, false);
    const made = await issue(B.owner);
    assert.equal(made.status, 201, JSON.stringify(made.body));
    const ob = await M.ZatcaOnboarding.findOne({ companyId: B.owner.companyId });
    const doc = await M.Invoice.findOne({ companyId: B.owner.companyId, 'zatca.icv': 1 });
    assert.equal(/<ds:X509Certificate>([^<]+)</.exec(doc.zatca.xml)[1], ob.productionCertificate);
    assert.equal(await M.AuditLog.countDocuments({ companyId: B.owner.companyId, action: /key_mismatch/ }), 0);
    fake.prod = 'mismatch';
    assert.ok(C);
  });

  it('simulation / production: a mismatch stops the setup, is logged, alerts support and does not switch the company', async () => {
    const { User } = M;
    const { signAuthToken } = await import('../utils/tokens.js');
    const res = await call('POST', '/api/auth/signup', null, { email: 'owner-d@example.com', mobile: '0500000001', password: 'password123' });
    assert.equal(res.status, 201);
    const D = { owner: await User.findOne({ email: 'owner-d@example.com' }) };
    D.owner.token = signAuthToken(D.owner);
    await completeProfile(D.owner, '399999999999983');
    await wizard(D.owner);
    await M.ZatcaOnboarding.updateOne({ companyId: D.owner.companyId }, { $set: { environment: 'simulation' } });
    const alerts = [];
    const orig = console.error;
    console.error = (m) => alerts.push(String(m));
    let f;
    try { f = await call('POST', '/api/zatca/phase2/finish', D.owner); } finally { console.error = orig; }
    assert.equal(f.status, 409);
    assert.equal(f.body.code, 'key_mismatch');
    assert.match(f.body.error, /Support has been told/);
    assert.ok(alerts.some((a) => /\[SUPPORT\].*does not match the signing key/.test(a)));
    const co = await M.Company.findById(D.owner.companyId);
    assert.equal(co.zatcaPhase, 1);
    assert.equal(co.zatcaConnectedAt, undefined);
    assert.ok(await M.AuditLog.findOne({ companyId: D.owner.companyId, action: 'zatca.key_mismatch' }));
    const ob = await M.ZatcaOnboarding.findOne({ companyId: D.owner.companyId });
    assert.equal(ob.status, 'tests_passed');
    assert.equal(ob.productionCertificate, undefined);
  });

  it('the banner data: setup-started shows once the owner starts, and Phase 2 once connected', async () => {
    const me = async (who) => (await call('GET', '/api/auth/me', who)).body.user.company.zatca;
    assert.deepEqual(await me(A.owner), { phase: 2, setupStarted: true });
    assert.deepEqual(await me(B.owner), { phase: 2, setupStarted: true });
  });

  it('shows the phase and connection to the owner for the dashboard', async () => {
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.deepEqual([s.body.phase, s.body.connected, s.body.environment], [2, true, 'sandbox']);
  });

  it('changing the VAT number of a connected company asks first, and ends the ZATCA connection only after the owner says yes', async () => {
    const before = await M.Company.findById(B.owner.companyId);
    assert.equal(before.zatcaPhase, 2);
    const vat = before.vatNumber;
    const fresh = '310000000000003';
    // no confirmation: refused, nothing changes
    const asked = await call('PUT', '/api/company', B.owner, { vatNumber: fresh });
    assert.equal(asked.status, 409);
    assert.equal(asked.body.code, 'VAT_CHANGE_DISCONNECTS_ZATCA');
    assert.match(asked.body.error, /disconnects this company from ZATCA/);
    let now = await M.Company.findById(B.owner.companyId);
    assert.deepEqual([now.vatNumber, now.zatcaPhase], [vat, 2]);
    assert.ok(await M.ZatcaOnboarding.findOne({ companyId: B.owner.companyId }));
    // the same number again is not a change
    assert.equal((await call('PUT', '/api/company', B.owner, { vatNumber: vat })).status, 200);
    // confirmed, but something else in the request is wrong: nothing is disconnected
    assert.equal((await call('PUT', '/api/company', B.owner, { vatNumber: fresh, confirmVatChange: true, crNumber: '123' })).status, 400);
    now = await M.Company.findById(B.owner.companyId);
    assert.deepEqual([now.vatNumber, now.zatcaPhase], [vat, 2]);
    assert.ok(await M.ZatcaOnboarding.findOne({ companyId: B.owner.companyId }));
    // confirmed: saved, and the company must set up ZATCA again
    const done = await call('PUT', '/api/company', B.owner, { vatNumber: fresh, confirmVatChange: true });
    assert.equal(done.status, 200, JSON.stringify(done.body));
    now = await M.Company.findById(B.owner.companyId);
    assert.deepEqual([now.vatNumber, now.zatcaPhase, Boolean(now.zatcaSetupStarted)], [fresh, 1, false]);
    assert.equal(await M.ZatcaOnboarding.findOne({ companyId: B.owner.companyId }), null);
    assert.equal(await M.AuditLog.countDocuments({ companyId: B.owner.companyId, action: 'zatca.disconnected_vat_change' }), 1);
    assert.deepEqual((await call('GET', '/api/auth/me', B.owner)).body.user.company.zatca, { phase: 1, setupStarted: false });
    const s = await call('GET', '/api/zatca/phase2', B.owner);
    assert.deepEqual([s.body.phase, s.body.connected], [1, false]);
  });
});
