// Certificate expiry, reminders and renewal. They need MongoDB (TEST_MONGO_URI) and OpenSSL. ZATCA is replaced by a
// stand-in: no live call is made.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { ZatcaApiError } from './client.js';
import { buildCsr } from './csr.js';
import { issueFromCsr, makeTestMaterial, opensslAvailable } from './testCertificate.js';
import * as dev from './devSwitches.js';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = (!BASE_URI && 'TEST_MONGO_URI is not set') || (!opensslAvailable() && 'OpenSSL is needed');
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_zcert$2') : '';
const OTP = '123345';
const DAY = 24 * 60 * 60 * 1000;

describe('ZATCA certificate expiry, reminders and renewal', { skip }, () => {
  let server, base, M, fake, cert;
  const A = {};
  const calls = [];
  const alerts = []; // what support would be told
  const secretsSeen = []; // every secret the stand-in handed out: none may turn up in a screen, a log or the audit trail

  async function call(method, path, who, body) {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json().catch(() => null) };
  }
  const line = () => ({ nameEn: 'Consulting', nameAr: 'استشارات', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard' });
  const issue = (who, extra = {}) => call('POST', '/api/invoices', who, { invoiceType: 'simplified', lines: [line()], issue: true, ...extra });
  const secret = (s) => { secretsSeen.push(s); return s; };

  // sign up an owner and take the company through the whole setup, with the stand-in answering for ZATCA
  async function connectedCompany(tag, vat = '399999999900003') {
    const { User } = M;
    const { signAuthToken } = await import('../utils/tokens.js');
    const who = {};
    const email = `owner-${tag}@example.com`;
    assert.equal((await call('POST', '/api/auth/signup', null, { email, mobile: '0500000001', password: 'password123' })).status, 201);
    who.owner = await User.findOne({ email });
    who.owner.token = signAuthToken(who.owner);
    who.token = who.owner.token;
    const c = await call('PUT', '/api/company', who, {
      legalNameEn: `Co ${tag}`, legalNameAr: 'شركة', vatNumber: vat, crNumber: '1010010000',
      address: { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' },
    });
    assert.equal(c.status, 200, JSON.stringify(c.body));
    assert.equal((await call('POST', '/api/zatca/phase2/start', who)).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/otp', who, { otp: OTP, industry: 'Retail' })).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/tests', who)).status, 200);
    const f = await call('POST', '/api/zatca/phase2/finish', who);
    assert.equal(f.status, 200, JSON.stringify(f.body));
    who.companyId = String(who.owner.companyId);
    return who;
  }

  before(async () => {
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    process.env.ZATCA_KEY_SECRET ||= 'test-key-secret-for-tests-only-0123456789';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('../app.js');
    const { User } = await import('../models/User.js');
    const { Company } = await import('../models/Company.js');
    const { Invoice } = await import('../models/Invoice.js');
    const { AuditLog } = await import('../models/AuditLog.js');
    const { ZatcaOnboarding } = await import('../models/ZatcaOnboarding.js');
    M = { User, Company, Invoice, AuditLog, ZatcaOnboarding };
    await Invoice.init();

    // the stand-in for ZATCA. Like the real sandbox, its production certificate is a fixed sample that is not made from our key.
    cert = makeTestMaterial('STAND-IN-CA');
    fake = { renew: 'ok', renewAnswerAfterTests: 'ok', failDoc: null };
    const client = {
      async requestComplianceCsid({ csrPem, otp }) {
        calls.push(['compliance', otp]);
        if (otp !== OTP) throw new ZatcaApiError('wrong_otp', 'bad');
        return { certificate: issueFromCsr(csrPem, cert), secret: secret('compliance-secret-value-123'), requestId: '1001' };
      },
      async submitComplianceInvoice() {
        calls.push(['test']);
        const n = calls.filter((c) => c[0] === 'test').length;
        if (fake.failDoc === n) return { passed: false, messages: ['BR-KSA-XX: the stand-in says no'] };
        return { passed: true, messages: [] };
      },
      async requestProductionCsid({ requestId }) {
        calls.push(['production', requestId]);
        return { certificate: cert.certificate, secret: secret('production-secret-value-456'), requestId: '2002' };
      },
      async renewProductionCsid({ csrPem, otp }) {
        calls.push(['renew', otp]);
        if (fake.delay) await new Promise((r) => setTimeout(r, fake.delay));
        if (otp !== OTP) throw new ZatcaApiError('wrong_otp', 'bad');
        if (fake.renew === 'fail') throw new ZatcaApiError('rejected', 'Invalid-CSR: the stand-in does not like it');
        if (fake.renew === 'unavailable') throw new ZatcaApiError('unavailable', 'down');
        if (fake.renew === 'not_compliant_no_id' && fake.secondCall) {
          fake.secondCall = false;
          return { kind: 'issued', certificate: cert.certificate, secret: secret('renewed-again-secret-654'), requestId: '4005' };
        }
        if (fake.renew === 'not_compliant' || fake.renew === 'not_compliant_no_id') {
          fake.secondCall = fake.renew === 'not_compliant_no_id';
          return { kind: 'not_compliant', complianceCertificate: issueFromCsr(csrPem, cert), complianceSecret: secret('renew-compliance-secret-789'), requestId: fake.renew === 'not_compliant' ? '3003' : '' };
        }
        return { kind: 'issued', certificate: cert.certificate, secret: secret('renewed-production-secret-321'), requestId: '4004' };
      },
    };
    server = createApp({ zatca: { client, buildCsr, autoSend: false, support: (m) => alerts.push(m) } }).listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
    Object.assign(A, await connectedCompany('a'));
  });

  after(async () => {
    server?.close();
    dev.resetSwitches();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('reads the expiry date from the certificate the company signs with (the compliance one in the sandbox)', async () => {
    const ob = await M.ZatcaOnboarding.findOne({ companyId: A.companyId });
    const { certificateValidity } = await import('./x509.js');
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.equal(s.status, 200);
    assert.equal(s.body.certificate.kind, 'compliance', 'sandbox workaround: it signs with the compliance certificate');
    assert.equal(new Date(s.body.certificate.expiresAt).getTime(), certificateValidity(ob.complianceCertificate).validTo.getTime());
    assert.ok(s.body.certificate.daysLeft >= 1 && s.body.certificate.daysLeft <= 3, `test certificates last 2 days, got ${s.body.certificate.daysLeft}`);
    const light = await call('GET', '/api/zatca/certificate', A.owner);
    assert.equal(light.body.certificate.expiresAt, s.body.certificate.expiresAt);
    assert.equal((await call('GET', '/api/zatca/certificate', null)).status, 401);
  });

  it('counts days left from the exact moment, and picks the right reminder', async () => {
    const { describeExpiry, dueMilestone } = await import('./expiry.js');
    const end = new Date('2031-12-31T21:00:00Z');
    const at = (ms) => new Date(end.getTime() - ms);
    assert.equal(describeExpiry(end, at(30 * DAY)).daysLeft, 30);
    assert.equal(describeExpiry(end, at(29.2 * DAY)).daysLeft, 30, 'a part of a day counts as a day left');
    assert.equal(describeExpiry(end, at(14 * DAY)).state, 'soon');
    assert.equal(describeExpiry(end, at(14 * DAY + 1000)).state, 'ok');
    assert.equal(describeExpiry(end, at(-1000)).state, 'expired');
    assert.equal(describeExpiry(end, at(-1000)).daysLeft, 0);
    assert.equal(dueMilestone(end, at(31 * DAY)), null);
    assert.equal(dueMilestone(end, at(30 * DAY)), 30);
    assert.equal(dueMilestone(end, at(10 * DAY)), 14, 'first seen at 10 days: the 14-day reminder, not also the 30');
    assert.equal(dueMilestone(end, at(3 * DAY)), 3);
    assert.equal(dueMilestone(end, at(2 * 60 * 60 * 1000)), 3, 'still the day before in Saudi time');
    assert.equal(dueMilestone(end, new Date('2031-12-31T22:00:00Z')), 0, '1 Jan 01:00 Saudi time: the day it ended has passed');
    const evening = new Date('2031-12-31T15:00:00Z'); // ends at 18:00 Saudi time
    assert.equal(dueMilestone(evening, new Date('2031-12-31T05:00:00Z')), 0, '08:00 Saudi time on the day it expires: that day is the reminder day');
  });

  it('never lets a test value reach the stored certificate, and is refused on a deployed server', async () => {
    const before = await M.ZatcaOnboarding.findOne({ companyId: A.companyId }).lean();
    dev.setCertificateExpiry(A.companyId, new Date(Date.now() + 5 * DAY));
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.equal(s.body.certificate.daysLeft, 5);
    const after = await M.ZatcaOnboarding.findOne({ companyId: A.companyId }).lean();
    assert.deepEqual(after, before, 'nothing was written');
    dev.setCertificateExpiry(A.companyId, null);
    process.env.STAGING = 'true';
    try {
      assert.throws(() => dev.setCertificateExpiry(A.companyId, new Date()), /not available on a deployed server/);
    } finally {
      delete process.env.STAGING;
    }
    assert.ok((await call('GET', '/api/zatca/phase2', A.owner)).body.certificate.daysLeft <= 3);
  });

  it('blocks new Phase 2 documents once the certificate has expired, with a message that points to renewal', async () => {
    const ok = await issue(A.owner);
    assert.equal(ok.status, 201, JSON.stringify(ok.body));
    dev.setCertificateExpiry(A.companyId, new Date(Date.now() - 60 * 1000));
    try {
      const blocked = await issue(A.owner);
      assert.equal(blocked.status, 409);
      assert.equal(blocked.body.code, 'CERTIFICATE_EXPIRED');
      assert.match(blocked.body.error, /expired on .* renewed/i);
      assert.equal((await call('GET', '/api/zatca/certificate', A.owner)).body.certificate.state, 'expired');
      assert.equal(await M.Invoice.countDocuments({ companyId: A.companyId, status: 'issued' }), 1, 'nothing was issued');
    } finally {
      dev.setCertificateExpiry(A.companyId, null);
    }
    assert.equal((await issue(A.owner)).status, 201, 'issuing works again once the date is normal');
  });

  it('reminds the owner at 30, 14 and 3 days and on the day, each once, and queues the same as emails', async () => {
    const { certificateReminders, sendQueuedEmails } = await import('./certReminders.js');
    const { Notification, EmailOutbox } = await import('../models/Notification.js');
    const B = await connectedCompany('b');
    dev.setCertificateExpiry(B.companyId, new Date(Date.now() + 200 * DAY)); // far away: nothing to remind
    const run = () => certificateReminders();
    const at = (days) => dev.setCertificateExpiry(A.companyId, new Date(Date.now() + days * DAY));
    const count = () => Notification.countDocuments({ userId: A.owner._id });
    try {
      at(31); await run();
      assert.equal(await count(), 0, 'nothing at 31 days');
      at(30); await run(); await run(); // the job runs again and again
      assert.equal(await count(), 1, 'the 30-day reminder, once');
      at(29.5); await run();
      assert.equal(await count(), 1, 'still the same milestone: no second one');
      at(14); await run(); await run();
      assert.equal(await count(), 2);
      at(3); await run(); await run();
      assert.equal(await count(), 3);
      at(-0.001); await run(); await run();
      assert.equal(await count(), 4, 'the day it expires (and after)');
      at(-5); await run();
      assert.equal(await count(), 4, 'days later: no repeat');
      const titles = (await Notification.find({ userId: A.owner._id }).sort({ createdAt: 1 })).map((n) => n.titleEn);
      assert.deepEqual(titles, ['Your ZATCA certificate expires in 30 days', 'Your ZATCA certificate expires in 14 days', 'Your ZATCA certificate expires in 3 days', 'Your ZATCA certificate has expired']);
      assert.equal(await Notification.countDocuments({ userId: B.owner._id }), 0, 'another company is not reminded');
      assert.equal(await EmailOutbox.countDocuments({ userId: A.owner._id, status: 'queued' }), 4, 'the same four are queued as emails');
      assert.equal(await Notification.countDocuments({ userId: A.owner._id, key: /^zatca-cert:/ }), 4);
    } finally {
      dev.setCertificateExpiry(A.companyId, null);
    }
    // email is off: nothing goes out, the queue waits
    delete process.env.EMAIL_ENABLED;
    const off = await sendQueuedEmails({ send: async () => assert.fail('no email may be sent while email is off') });
    assert.equal(off.enabled, false);
    assert.ok(off.waiting >= 4);
    // switched on: they go out once
    process.env.EMAIL_ENABLED = 'true';
    try {
      const sentTo = [];
      const on = await sendQueuedEmails({ send: async (m) => sentTo.push(m.subject) });
      assert.ok(on.sent >= 4 && sentTo.includes('Your ZATCA certificate expires in 14 days'));
      assert.equal((await sendQueuedEmails({ send: async () => assert.fail('already sent') })).sent, 0);
    } finally {
      delete process.env.EMAIL_ENABLED;
    }
  });

  it('shows the owner the reminders in the bell, and only their own', async () => {
    const mine = await call('GET', '/api/notifications', A.owner);
    assert.equal(mine.status, 200);
    assert.equal(mine.body.unread, 4);
    assert.equal(mine.body.notifications.length, 4);
    assert.match(mine.body.notifications[0].bodyAr, /\S/);
    const other = await connectedCompany('c');
    assert.equal((await call('GET', '/api/notifications', other)).body.notifications.length, 0);
    assert.equal((await call('POST', '/api/notifications/read', other, {})).status, 200);
    assert.equal((await call('GET', '/api/notifications', A.owner)).body.unread, 4, 'someone else reading does not mark mine');
    await call('POST', '/api/notifications/read', A.owner, {});
    assert.equal((await call('GET', '/api/notifications', A.owner)).body.unread, 0);
    assert.equal((await call('GET', '/api/notifications', null)).status, 401);
  });

  // ---- renewal

  const stored = () => M.ZatcaOnboarding.findOne({ companyId: A.companyId }).select('+privateKeyEncrypted +productionSecretEncrypted +complianceSecretEncrypted').lean();
  const material = (o) => JSON.stringify([o.privateKeyEncrypted, o.productionCertificate, o.productionSecretEncrypted, o.complianceCertificate, o.complianceSecretEncrypted, o.productionRequestId, o.complianceRequestId]);
  const lastDoc = () => M.Invoice.findOne({ companyId: A.companyId, 'zatca.icv': { $type: 'number' } }).sort({ 'zatca.icv': -1 }).lean();
  const renew = (who = A.owner, otp = OTP) => call('POST', '/api/zatca/phase2/renew', who, { otp });

  it('renews in the sandbox: a new key and certificates, and numbering and the chain go on without a gap', async () => {
    fake.renew = 'ok';
    assert.equal((await issue(A.owner)).status, 201);
    const last = await lastDoc();
    const before = await stored();
    const beforeSerial = (await call('GET', '/api/zatca/certificate', A.owner)).body.certificate.serial;
    const r = await renew();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const after = await stored();
    assert.notEqual(after.privateKeyEncrypted, before.privateKeyEncrypted, 'a new key');
    assert.notEqual(after.complianceCertificate, before.complianceCertificate, 'the sandbox also gets a new compliance certificate, made from the new key');
    assert.ok(after.renewal.lastRenewedAt);
    assert.equal(after.renewal.lockedAt, undefined, 'the lock is released');
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.equal(s.body.certificate.kind, 'compliance');
    assert.notEqual(s.body.certificate.serial, beforeSerial, 'a new certificate');
    assert.ok(s.body.renewal.lastRenewedAt);
    // the next document continues the chain
    const next = await issue(A.owner);
    assert.equal(next.status, 201, JSON.stringify(next.body));
    const nextDoc = await lastDoc();
    assert.equal(nextDoc.zatca.icv, last.zatca.icv + 1, 'the counter goes on');
    assert.equal(nextDoc.zatca.previousHash, last.zatca.hash, 'the chain goes on');
    assert.equal(nextDoc.sequence, last.sequence + 1, 'the numbering goes on');
    const { certificateValidity } = await import('./x509.js');
    assert.ok(certificateValidity(after.complianceCertificate).validTo > new Date(), 'the new certificate is in date');
    assert.ok(calls.some((c) => c[0] === 'renew') && calls.filter((c) => c[0] === 'compliance').length >= 2, 'renewal, then a new compliance certificate for the sandbox');
  });

  it('keeps every key, secret and code out of screens, the audit trail and the database errors', async () => {
    const texts = [];
    texts.push(JSON.stringify((await call('GET', '/api/zatca/phase2', A.owner)).body));
    texts.push(JSON.stringify((await call('GET', '/api/notifications', A.owner)).body));
    texts.push(JSON.stringify(await M.AuditLog.find({ companyId: A.companyId }).lean()));
    const ob = await M.ZatcaOnboarding.findOne({ companyId: A.companyId }).lean();
    texts.push(JSON.stringify(ob.renewal || {}), JSON.stringify(ob.lastError || {}));
    const all = texts.join('\n');
    for (const s of secretsSeen) assert.ok(!all.includes(s), 'a secret leaked');
    assert.ok(!all.includes(OTP), 'the code leaked');
    assert.ok(!/BEGIN (EC )?PRIVATE KEY/.test(all));
    const actions = (await M.AuditLog.find({ companyId: A.companyId }).lean()).map((a) => a.action);
    assert.ok(actions.includes('zatca.renewal_started') && actions.includes('zatca.renewal_completed'), actions.join());
  });

  it('a failed renewal changes nothing: the current certificate keeps signing, the owner reads why, support is told', async () => {
    fake.renew = 'fail';
    const before = material(await stored());
    const alertsBefore = alerts.length;
    const r = await renew();
    assert.equal(r.status, 422);
    assert.match(r.body.error, /did not accept|Invalid-CSR/i);
    assert.equal(material(await stored()), before, 'the key and certificates are exactly as they were');
    assert.equal(alerts.length, alertsBefore + 1, 'support was told');
    assert.ok(!alerts.at(-1).includes(OTP));
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.match(s.body.renewal.lastError.message, /\S/);
    assert.equal(s.body.renewal.inProgress, false, 'it can be tried again');
    assert.equal((await issue(A.owner)).status, 201, 'invoicing carries on with the current certificate');
    // a wrong code is the owner's to fix: no alert to support
    fake.renew = 'ok';
    const wrong = await renew(A.owner, 'WRONG-1');
    assert.equal(wrong.status, 422);
    assert.equal(wrong.body.code, 'wrong_otp');
    assert.equal(alerts.length, alertsBefore + 1, 'no alert for a wrong code');
    // ZATCA unreachable
    fake.renew = 'unavailable';
    const down = await renew();
    assert.equal(down.status, 422);
    assert.match(down.body.error, /could not be reached/i);
    assert.equal(material(await stored()), before);
    fake.renew = 'ok';
  });

  it('when ZATCA asks for the compliance tests (428): runs them, then asks for the certificate with the request ID', async () => {
    fake.renew = 'not_compliant';
    const before = await stored();
    const testsBefore = calls.filter((c) => c[0] === 'test').length;
    const callsBefore = calls.length;
    const r = await renew();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const mine = calls.slice(callsBefore);
    assert.equal(mine.filter((c) => c[0] === 'test').length, 6, 'all six test documents');
    assert.deepEqual(mine.find((c) => c[0] === 'production'), ['production', '3003'], 'with the request ID from the 428');
    assert.equal(mine.filter((c) => c[0] === 'renew').length, 1, 'no second PATCH');
    assert.equal(mine.filter((c) => c[0] === 'compliance').length, 0, 'the compliance certificate came with the 428');
    assert.equal((await stored()).productionRequestId, '2002');
    assert.notEqual((await stored()).privateKeyEncrypted, before.privateKeyEncrypted);
    assert.equal(calls.filter((c) => c[0] === 'test').length, testsBefore + 6);
    assert.equal((await issue(A.owner)).status, 201);
  });

  it('a failed compliance test during renewal keeps the old certificate and says to start again with a new code', async () => {
    fake.renew = 'not_compliant';
    const before = material(await stored());
    fake.failDoc = calls.filter((c) => c[0] === 'test').length + 3; // the third test document fails
    const alertsBefore = alerts.length;
    const r = await renew();
    fake.failDoc = null;
    assert.equal(r.status, 422);
    assert.equal(r.body.code, 'test_failed');
    assert.match(r.body.error, /current certificate stays in use/i);
    assert.match(r.body.error, /new code/i);
    assert.equal(material(await stored()), before);
    assert.equal(alerts.length, alertsBefore + 1);
    assert.equal((await issue(A.owner)).status, 201);
  });

  it('when the 428 has no request ID: sends the same request again (unconfirmed path)', async () => {
    fake.renew = 'not_compliant_no_id';
    const callsBefore = calls.length;
    const r = await renew();
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const mine = calls.slice(callsBefore);
    assert.equal(mine.filter((c) => c[0] === 'renew').length, 2, 'the PATCH was sent again');
    assert.equal(mine.filter((c) => c[0] === 'production').length, 0);
    assert.equal(mine.filter((c) => c[0] === 'test').length, 6);
    fake.renew = 'ok';
  });

  it('runs one renewal at a time, and only for the owner of a connected company', async () => {
    fake.delay = 200;
    const [a, b] = await Promise.all([renew(), renew()]);
    fake.delay = 0;
    assert.deepEqual([a.status, b.status].sort(), [200, 409], 'one ran, the other was told to wait');
    assert.equal([a, b].find((x) => x.status === 409).body.code, 'RENEWAL_RUNNING');
    assert.equal((await call('POST', '/api/zatca/phase2/renew', null, { otp: OTP })).status, 401);
    const noCode = await call('POST', '/api/zatca/phase2/renew', A.owner, {});
    assert.equal(noCode.status, 400);
    assert.ok(noCode.body.fields.otp);
  });

  it('an expired certificate is fixed by renewing: issuing works again afterwards', async () => {
    fake.renew = 'ok';
    dev.setCertificateExpiry(A.companyId, new Date(Date.now() - 60 * 1000));
    const blocked = await issue(A.owner);
    assert.equal(blocked.status, 409);
    assert.equal(blocked.body.code, 'CERTIFICATE_EXPIRED');
    assert.equal((await renew()).status, 200, 'renewing is allowed while expired');
    const after = await issue(A.owner);
    assert.equal(after.status, 201, JSON.stringify(after.body));
    assert.notEqual((await call('GET', '/api/zatca/certificate', A.owner)).body.certificate.state, 'expired');
  });

  it('the testing tool sets a pretend expiry date in local development only, and saves nothing', async () => {
    const dev2 = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null) }));
    const snapshot = JSON.stringify(await M.ZatcaOnboarding.find().lean());
    delete process.env.DEV_MODE;
    assert.equal((await dev2('/api/dev/zatca/certificate-expiry', { companyId: A.companyId, days: 3 })).status, 403, 'refused when development mode is off');
    process.env.DEV_MODE = 'true';
    try {
      const r = await dev2('/api/dev/zatca/certificate-expiry', { companyId: A.companyId, days: 3 });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.certificate.daysLeft, 3);
      assert.equal((await call('GET', '/api/zatca/certificate', A.owner)).body.certificate.daysLeft, 3);
      assert.equal(JSON.stringify(await M.ZatcaOnboarding.find().lean()), snapshot, 'nothing stored was changed');
      assert.equal((await dev2('/api/dev/zatca/certificate-expiry', { companyId: A.companyId, clear: true })).status, 200);
      assert.equal((await dev2('/api/dev/zatca/certificate-expiry', { companyId: A.companyId })).status, 400);
      process.env.STAGING = 'true';
      const deployed = await dev2('/api/dev/zatca/certificate-expiry', { companyId: A.companyId, days: 3 });
      assert.equal(deployed.status, 400, 'refused on a deployed server');
      assert.match(deployed.body.error, /not available on a deployed server/);
    } finally {
      delete process.env.STAGING;
      delete process.env.DEV_MODE;
      dev.resetSwitches();
    }
  });
});
