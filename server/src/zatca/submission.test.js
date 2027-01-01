// Sending to ZATCA: clearance, reporting, retries, order, duplicates, rejections, the 12-hour alert.
// ZATCA's gateway is replaced by a stand-in that answers as clearance.pdf and reporting.pdf describe: no live call is made.
// (The real sandbox is exercised by scripts/live/*.mjs.) Needs MongoDB (TEST_MONGO_URI) and OpenSSL.
import { describe, it, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import mongoose from 'mongoose';
import { ZatcaApiError } from './client.js';
import { buildCsr } from './csr.js';
import { issueFromCsr, makeTestMaterial, opensslAvailable } from './testCertificate.js';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = (!BASE_URI && 'TEST_MONGO_URI is not set') || (!opensslAvailable() && 'OpenSSL is needed');
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_clearance$2') : '';
const SECRET_MARK = 'production-secret-value-456';

describe('Sending to ZATCA (clearance and reporting)', { skip }, () => {
  let server, base, M, S, dev, A, B;
  const calls = [];
  const queue = []; // answers the stand-in gives next; empty = accept
  let delayMs = 0;

  const t0 = new Date('2027-01-10T08:00:00Z');
  const at = (minutes) => new Date(t0.getTime() + minutes * 60000);
  const msg = (code, message, type = 'ERROR', category = 'KSA') => ({ type, code, category, message });
  const answer = (o) => ({ httpStatus: 200, startedAt: new Date(), endedAt: new Date(), warnings: [], errors: [], ...o });
  const clearedFrom = (xml) => xml.replace(/(<cbc:ID>QR<\/cbc:ID>[\s\S]*?<cbc:EmbeddedDocumentBinaryObject mimeCode="text\/plain">)[^<]*/, '$1CLEAREDQRFROMZATCA==').replace('</Invoice>', '<!-- ZATCA stamp --></Invoice>');
  const standIn = {
    async submitDocument(req) {
      const xml = Buffer.from(req.xmlBase64, 'base64').toString('utf8');
      calls.push({ kind: req.kind, uuid: req.uuid, hash: req.invoiceHash, xml, clearanceStatus: req.clearanceStatus });
      if (delayMs) await new Promise((r) => setTimeout(r, delayMs));
      const next = queue.shift();
      if (next) return typeof next === 'function' ? next(req, xml) : next;
      return answer({ outcome: 'accepted', clearedXml: req.kind === 'clearance' ? clearedFrom(xml) : '' });
    },
  };

  async function call(method, path, who, body) {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    const type = res.headers.get('content-type') || '';
    const out = type.includes('json') ? await res.json().catch(() => null) : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: out };
  }
  const line = (extra = {}) => ({ nameEn: 'Consulting', nameAr: 'استشارات', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard', ...extra });
  const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' } };
  const issueSimplified = async (extra = {}) => {
    const r = await call('POST', '/api/invoices', A.owner, { invoiceType: 'simplified', lines: [line()], issue: true, ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.invoice;
  };
  const issueStandard = async (extra = {}) => {
    const r = await call('POST', '/api/invoices', A.owner, { invoiceType: 'standard', buyer, lines: [line()], issue: true, ...extra });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.invoice;
  };
  const doc = (id) => M.Invoice.findById(id);
  const run = (now) => S.processCompany(A.owner.companyId, { now });
  const clientFor = (inv) => `/api/invoices/${inv._id || inv.id}`;

  before(async () => {
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('../app.js');
    M = {
      User: (await import('../models/User.js')).User,
      Company: (await import('../models/Company.js')).Company,
      Invoice: (await import('../models/Invoice.js')).Invoice,
      AuditLog: (await import('../models/AuditLog.js')).AuditLog,
      ZatcaExchange: (await import('../models/ZatcaExchange.js')).ZatcaExchange,
      ZatcaOnboarding: (await import('../models/ZatcaOnboarding.js')).ZatcaOnboarding,
    };
    S = await import('./submission.js');
    dev = await import('./devSwitches.js');
    const { signAuthToken } = await import('../utils/tokens.js');
    await M.Invoice.init();
    await M.ZatcaExchange.init();

    const cert = makeTestMaterial('STAND-IN-CA');
    const onboardingClient = {
      async requestComplianceCsid({ csrPem, otp }) {
        if (otp !== 'ZX9-OTP-4417') throw new ZatcaApiError('wrong_otp', 'bad');
        return { certificate: issueFromCsr(csrPem, cert), secret: 'compliance-secret-value-123', requestId: '1001' };
      },
      async submitComplianceInvoice() { return { passed: true, messages: [] }; },
      async requestProductionCsid() { return { certificate: cert.certificate, secret: SECRET_MARK, requestId: '2002' }; },
    };
    server = createApp({ zatca: { client: onboardingClient, buildCsr, submitClient: standIn, autoSend: false } }).listen(0);
    base = `http://127.0.0.1:${server.address().port}`;

    A = {};
    B = {};
    for (const [who, email] of [[A, 'owner-a@example.com'], [B, 'owner-b@example.com']]) {
      assert.equal((await call('POST', '/api/auth/signup', null, { email, mobile: '0500000001', password: 'password123' })).status, 201);
      who.owner = await M.User.findOne({ email });
    }
    A.cashier = await M.User.create({ email: 'cashier-a@example.com', mobile: '0500000002', passwordHash: await M.User.hashPassword('password123'), companyId: A.owner.companyId, role: 'cashier', status: 'active' });
    for (const who of [A.owner, A.cashier, B.owner]) who.token = signAuthToken(who);
    const profile = { legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber: '399999999900003', crNumber: '1010000000', address: { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' } };
    assert.equal((await call('PUT', '/api/company', A.owner, profile)).status, 200);
    assert.equal((await call('PUT', '/api/company', B.owner, { ...profile, legalNameEn: 'Other Co', vatNumber: '399999999999993' })).status, 200);
    // company A goes through the setup (stand-in certificate); company B stays on Phase 1
    assert.equal((await call('POST', '/api/zatca/phase2/start', A.owner)).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/otp', A.owner, { otp: 'ZX9-OTP-4417', industry: 'Retail' })).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/tests', A.owner)).status, 200);
    assert.equal((await call('POST', '/api/zatca/phase2/finish', A.owner)).status, 200);
  });

  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  beforeEach(() => {
    calls.length = 0;
    queue.length = 0;
    delayMs = 0;
    dev.resetSwitches();
  });

  // ---------------------------------------------------------------- reporting (simplified)

  it('a simplified invoice is shown at once and left for the job; a standard one is cleared before the reply; nothing is sent after a reply', async () => {
    await M.Invoice.deleteMany({ companyId: A.owner.companyId });
    S.configureSubmission({ autoKick: true });
    try {
      delayMs = 1500; // ZATCA is slow
      const started = Date.now();
      const inv = await issueSimplified();
      const took = Date.now() - started;
      assert.ok(took < 1400, `the invoice must not wait for ZATCA (took ${took} ms)`);
      assert.ok(inv.qr, 'the QR is there');
      assert.equal(inv.zatca.status, 'pending');
      assert.equal((await call('GET', `${clientFor(inv)}/pdf`, A.owner)).status, 200, 'a simplified invoice can be given to the customer at once');
      await new Promise((r) => setTimeout(r, 2200));
      assert.equal(calls.length, 0, 'nothing is sent in the background after the reply (Vercel would cut it off)');
      assert.equal((await doc(inv.id || inv._id)).zatca.status, 'pending');
      // the job (the cron route) sends it
      delayMs = 0;
      await run(at(0));
      const d = await doc(inv.id || inv._id);
      assert.equal(d.zatca.status, 'reported');
      assert.equal(d.zatca.channel, 'reporting');
      assert.ok(d.zatca.submittedAt);
      assert.equal(calls.length, 1);
      assert.equal(calls[0].kind, 'reporting');
      assert.equal(calls[0].uuid, d.uuid);
      assert.equal(calls[0].hash, d.zatca.hash);
      assert.equal(calls[0].xml, d.zatca.xml, 'exactly the signed document');
      // a standard invoice: the reply itself already has ZATCA's clearance
      calls.length = 0;
      const std = await issueStandard();
      assert.equal(std.zatca.status, 'cleared', 'cleared while the person waited');
      assert.equal(calls.length, 1);
      assert.equal(calls[0].kind, 'clearance');
    } finally {
      S.configureSubmission({ autoKick: false });
      delayMs = 0;
    }
  });

  it('accepted with warnings: Reported, with the warnings visible in plain language', async () => {
    queue.push(answer({ httpStatus: 202, outcome: 'accepted', warnings: [msg('BR-KSA-98', '[BR-KSA-98] - The simplified invoice should be submitted within 24 hours of issuing the invoice.', 'WARNING')] }));
    const inv = await issueSimplified();
    await run(at(0));
    const d = await call('GET', clientFor(inv), A.owner);
    assert.equal(d.body.invoice.zatca.status, 'reported');
    assert.equal(d.body.invoice.zatca.warnings.length, 1);
    assert.match(d.body.invoice.zatca.warnings[0].en, /more than 24 hours/);
    assert.match(d.body.invoice.zatca.warnings[0].original, /BR-KSA-98/);
    assert.ok(d.body.invoice.zatca.warnings[0].ar.length > 10);
  });

  it('a validation error is Rejected with the fix in plain words, is never retried, never shareable, and stays in the chain', async () => {
    queue.push(answer({ httpStatus: 400, outcome: 'rejected', errors: [msg('BR-KSA-37', 'The seller address building number must contain 4 digits.')] }));
    const bad = await issueSimplified();
    const next = await issueSimplified();
    await run(at(0));
    assert.equal(calls.length, 2, 'the rejected one was sent once; the next one still went');
    const d = await doc(bad.id || bad._id);
    assert.equal(d.zatca.status, 'rejected');
    assert.match(d.zatca.errors[0].en, /address/i);
    assert.match(d.zatca.errors[0].fieldEn, /Company settings/);
    assert.equal(d.zatca.errors[0].original, 'The seller address building number must contain 4 digits.');
    // nothing sends it again
    await run(at(600));
    assert.equal(calls.length, 2);
    // never shareable, editable or deletable
    for (const [method, path] of [['GET', '/pdf'], ['POST', '/share'], ['POST', '/email']]) {
      const r = await call(method, `${clientFor(bad)}${path}`, A.owner, method === 'POST' ? { to: 'x@example.com' } : undefined);
      assert.equal(r.status, 409, path);
      assert.equal(r.body.code, 'REJECTED');
    }
    assert.equal((await call('PUT', clientFor(bad), A.owner, { invoiceType: 'simplified', lines: [line()] })).status, 409);
    assert.equal((await call('DELETE', clientFor(bad), A.owner)).status, 409);
    // the chain goes on past it: the next document points at the rejected one's hash
    const n = await doc(next.id || next._id);
    assert.equal(n.zatca.previousHash, d.zatca.hash);
    assert.equal(n.zatca.icv, d.zatca.icv + 1);
    assert.equal(n.zatca.status, 'reported');
  });

  it('network errors, timeouts, rate limits and server errors stay Pending and are retried later with the very same document', async () => {
    const inv = await issueSimplified();
    for (const note of ['ZATCA could not be reached.', 'ZATCA did not answer in time.', 'ZATCA answered 429.', 'ZATCA answered 503.']) queue.push(answer({ httpStatus: note.includes('429') ? 429 : note.includes('503') ? 503 : 0, outcome: 'retry', note }));
    const waits = [];
    let now = at(0);
    for (let i = 0; i < 4; i += 1) {
      await run(now);
      const d = await doc(inv.id || inv._id);
      assert.equal(d.zatca.status, 'pending');
      assert.equal(d.zatca.attempts, i + 1);
      waits.push(d.zatca.nextAttemptAt - now);
      now = new Date(d.zatca.nextAttemptAt.getTime() + 1000);
    }
    assert.deepEqual(waits, [60000, 120000, 300000, 600000], 'the waits grow');
    await run(now);
    const final = await doc(inv.id || inv._id);
    assert.equal(final.zatca.status, 'reported');
    assert.equal(calls.length, 5);
    assert.equal(new Set(calls.map((c) => c.uuid)).size, 1, 'one UUID');
    assert.equal(new Set(calls.map((c) => c.hash)).size, 1, 'one hash');
    assert.equal(new Set(calls.map((c) => c.xml)).size, 1, 'one document, byte for byte');
    assert.equal(final.zatca.icv, final.zatca.icv);
  });

  it('is not sent before its retry time, and the ones after it wait (order is kept)', async () => {
    const first = await issueSimplified();
    const second = await issueSimplified();
    queue.push(answer({ httpStatus: 503, outcome: 'retry' }));
    await run(at(0));
    assert.equal(calls.length, 1, 'the second one did not go ahead of the first');
    await run(at(0.5));
    assert.equal(calls.length, 1, 'too early: nothing is sent');
    await run(at(2));
    assert.deepEqual(calls.map((c) => c.uuid), [(await doc(first.id || first._id)).uuid, (await doc(first.id || first._id)).uuid, (await doc(second.id || second._id)).uuid]);
  });

  it('with ZATCA switched off, 5 documents show Pending; switched back on, all 5 are Reported in order with no duplicates', async () => {
    dev.setUnreachable(true);
    const made = [];
    for (let i = 0; i < 5; i += 1) made.push(await issueSimplified());
    let now = at(0);
    await run(now);
    await run(new Date(now.getTime() + 3600000));
    assert.equal(calls.length, 0, 'nothing reached ZATCA');
    const list = await call('GET', '/api/invoices?status=pending', A.owner);
    assert.equal(list.body.invoices.filter((x) => made.some((m) => (m.id || m._id) === x.id)).length, 5);
    assert.ok(list.body.invoices.every((x) => x.zatcaStatus === 'pending'));
    const ex = await M.ZatcaExchange.find({ invoiceId: made[0].id || made[0]._id });
    assert.ok(ex.length >= 1 && ex.every((e) => e.result === 'simulated_down'));

    dev.setUnreachable(false);
    now = at(240);
    await run(now);
    const docs = await Promise.all(made.map((m) => doc(m.id || m._id)));
    assert.ok(docs.every((d) => d.zatca.status === 'reported'));
    assert.deepEqual(calls.map((c) => c.uuid), docs.map((d) => d.uuid), 'sent in the order they were issued');
    assert.equal(new Set(calls.map((c) => c.uuid)).size, 5, 'no duplicates');
    assert.deepEqual(docs.map((d) => d.zatca.icv), [0, 1, 2, 3, 4].map((i) => docs[0].zatca.icv + i));
  });

  it('a timeout followed by "already submitted" is recorded as accepted and never sent under new identifiers', async () => {
    const inv = await issueSimplified();
    queue.push(answer({ httpStatus: 0, outcome: 'retry', note: 'ZATCA did not answer in time.' }));
    queue.push(answer({ httpStatus: 409, outcome: 'duplicate', errors: [msg('', 'Invoice was already Reported successfully earlier.')] }));
    await run(at(0));
    await run(at(5));
    const d = await doc(inv.id || inv._id);
    assert.equal(d.zatca.status, 'reported');
    assert.equal(d.zatca.duplicateAccepted, true);
    assert.equal(calls.length, 2);
    assert.equal(calls[0].uuid, calls[1].uuid);
    assert.equal(calls[0].hash, calls[1].hash);
    assert.equal(calls[0].xml, calls[1].xml);
    await run(at(900));
    assert.equal(calls.length, 2, 'never sent again');
    const ex = await M.ZatcaExchange.find({ invoiceId: d._id }).sort({ requestAt: 1 });
    assert.deepEqual(ex.map((e) => e.result), ['retry', 'duplicate']);
  });

  // ---------------------------------------------------------------- clearance (standard)

  it('a standard invoice waits for clearance: nothing can be downloaded, printed, emailed or shared, then ZATCA clears it', async () => {
    const inv = await issueStandard();
    assert.equal(inv.zatca.status, 'pending');
    assert.equal(inv.zatca.channel, 'clearance');
    assert.equal(inv.share.allowed, false);
    for (const [method, path] of [['GET', '/pdf'], ['GET', '/qr.png'], ['POST', '/share'], ['POST', '/email']]) {
      const r = await call(method, `${clientFor(inv)}${path}`, A.owner, method === 'POST' ? { to: 'x@example.com' } : undefined);
      assert.equal(r.status, 409, `${path} while waiting`);
      assert.equal(r.body.code, 'WAITING_FOR_ZATCA');
    }
    const d0 = await doc(inv.id || inv._id);
    assert.equal(d0.shareToken, undefined, 'no link was made');

    await run(at(0));
    assert.equal(calls.length, 1);
    assert.equal(calls[0].kind, 'clearance');
    assert.equal(calls[0].clearanceStatus, '1');
    const d = await doc(inv.id || inv._id);
    assert.equal(d.zatca.status, 'cleared');
    assert.equal(d.zatca.clearedXml, clearedFrom(d.zatca.xml), 'ZATCA’s document, exactly as returned');
    assert.match(d.zatca.clearedXml, /ZATCA stamp/);
    assert.equal(d.zatca.clearedQr, 'CLEAREDQRFROMZATCA==', 'the QR comes from ZATCA’s document');
    assert.equal(d.zatca.xml.includes('ZATCA stamp'), false, 'our signed copy is untouched');

    // now it can go out
    const share = await call('POST', `${clientFor(inv)}/share`, A.owner);
    assert.equal(share.status, 200);
    const pdfRes = await fetch(base + `${clientFor(inv)}/pdf`, { headers: { Authorization: `Bearer ${A.owner.token}` } });
    assert.equal(pdfRes.status, 200);
    const pdf = Buffer.from(await pdfRes.arrayBuffer());
    const text = pdf.toString('latin1');
    assert.match(text, /^%PDF-1\.7/);
    assert.match(text, /pdfaid:part>3|pdfaid:part="3"/, 'PDF/A-3');
    assert.match(text, /AFRelationship \/Alternative/);
    // the attached file is the cleared XML
    let found = false;
    for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
      try {
        if (zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('utf8') === d.zatca.clearedXml) found = true;
      } catch { /* not a compressed stream */ }
    }
    assert.ok(found, 'the cleared XML is embedded in the PDF');
  });

  it('clearance switched off (303): the same document is submitted through reporting and becomes Reported', async () => {
    queue.push(answer({ httpStatus: 303, outcome: 'use_reporting' }));
    const inv = await issueStandard();
    await run(at(0));
    assert.deepEqual(calls.map((c) => c.kind), ['clearance', 'reporting']);
    assert.equal(calls[0].uuid, calls[1].uuid);
    assert.equal(calls[0].hash, calls[1].hash);
    assert.equal(calls[1].clearanceStatus, '0');
    const d = await doc(inv.id || inv._id);
    assert.equal(d.zatca.status, 'reported');
    assert.equal(d.zatca.channel, 'reporting');
    assert.equal((await call('GET', `${clientFor(inv)}/pdf`, A.owner)).status, 200, 'accepted, so it can go out');
  });

  it('a rejected standard invoice is Rejected with the reason, not shareable; a corrected new invoice (prefilled) gets new identifiers and is cleared', async () => {
    queue.push(answer({ httpStatus: 400, outcome: 'rejected', errors: [msg('BR-KSA-67', 'If the buyer country code (BT-55) is "SA", then the Buyer postal code(BT-53) must be 5 digits.')] }));
    const rejected = await issueStandard();
    await run(at(0));
    const r = await doc(rejected.id || rejected._id);
    assert.equal(r.zatca.status, 'rejected');
    assert.match(r.zatca.errors[0].en, /customer’s address/);
    assert.equal(r.zatca.clearedXml, undefined);
    assert.equal((await call('GET', `${clientFor(rejected)}/pdf`, A.owner)).status, 409);

    const prefill = await call('GET', `${clientFor(rejected)}/correction`, A.owner);
    assert.equal(prefill.status, 200);
    assert.equal(prefill.body.invoiceType, 'standard');
    assert.equal(prefill.body.lines[0].unitPrice, 100);
    assert.equal(prefill.body.buyer.nameEn, 'Al Noor Trading');

    const fixed = await issueStandard({ correctionOf: String(r._id) });
    const f = await doc(fixed.id || fixed._id);
    assert.notEqual(f.number, r.number);
    assert.notEqual(f.uuid, r.uuid);
    assert.equal(f.zatca.icv, r.zatca.icv + 1, 'its own counter value');
    assert.equal(f.zatca.previousHash, r.zatca.hash, 'previous hash = the rejected one, which stays in the chain');
    assert.notEqual(f.zatca.hash, r.zatca.hash);
    assert.equal(String(f.correctionOf), String(r._id));
    await run(at(10));
    assert.equal((await doc(f._id)).zatca.status, 'cleared');
    assert.equal(calls.length, 2);
    const shown = await call('GET', clientFor(rejected), A.owner);
    assert.equal(shown.body.invoice.correctedByNumber, f.number);
    // the rejected one is only corrected once
    const again = await call('POST', '/api/invoices', A.owner, { invoiceType: 'standard', buyer, lines: [line()], correctionOf: String(r._id) });
    assert.equal(again.status, 400);
    // and only a rejected document can be corrected
    const notRejected = await call('POST', '/api/invoices', A.owner, { invoiceType: 'standard', buyer, lines: [line()], correctionOf: String(f._id) });
    assert.equal(notRejected.status, 400);
    assert.equal((await call('GET', `${clientFor(f)}/correction`, A.owner)).status, 409);
  });

  it('a standard credit note is cleared and a simplified debit note is reported, each linked to its original', async () => {
    const std = await issueStandard();
    const simp = await issueSimplified();
    await run(at(0));
    calls.length = 0;
    const cn = await call('POST', `${clientFor(std)}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 40 })] });
    const dn = await call('POST', `${clientFor(simp)}/notes`, A.owner, { docType: 'debit_note', reasonCode: '3', lines: [line({ unitPrice: 10 })] });
    assert.equal(cn.status, 201, JSON.stringify(cn.body));
    assert.equal(dn.status, 201, JSON.stringify(dn.body));
    await run(at(5));
    assert.deepEqual(calls.map((c) => c.kind), ['clearance', 'reporting']);
    const c = await doc(cn.body.invoice.id || cn.body.invoice._id);
    const d = await doc(dn.body.invoice.id || dn.body.invoice._id);
    assert.equal(c.zatca.status, 'cleared');
    assert.equal(d.zatca.status, 'reported');
    assert.equal(String(c.originalInvoiceId), String(std.id || std._id));
    assert.equal(String(d.originalInvoiceId), String(simp.id || simp._id));
    assert.match(calls[0].xml, new RegExp(`<cbc:ID>${std.number}</cbc:ID>\\s*</cac:InvoiceDocumentReference>`));
  });

  it('a rejected credit note gives its amount back, so it can be credited again', async () => {
    const std = await issueStandard();
    await run(at(0));
    queue.push(answer({ httpStatus: 400, outcome: 'rejected', errors: [msg('BR-KSA-17', 'Debit and credit note must contain the reason (KSA-10).')] }));
    const cn = await call('POST', `${clientFor(std)}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 100 })] });
    assert.equal(cn.status, 201);
    assert.equal((await call('GET', clientFor(std), A.owner)).body.invoice.remainingToCredit, 0);
    await run(at(5));
    const after = await call('GET', clientFor(std), A.owner);
    assert.equal(after.body.invoice.remainingToCredit, 115, 'the rejected credit note took nothing back');
    assert.match((await doc(cn.body.invoice.id || cn.body.invoice._id)).zatca.errors[0].en, /reason/);
  });

  // ---------------------------------------------------------------- alerts, trial, activity, secrets

  it('12 hours after issue an unreported simplified invoice alerts the owner (in the app) and support, once', async () => {
    const inv = await issueSimplified();
    dev.setUnreachable(true);
    const logged = [];
    const orig = console.error;
    console.error = (...a) => { logged.push(a.join(' ')); };
    try {
      await S.runZatcaJob({ now: new Date(Date.now() + 11 * 3600000) });
      assert.equal((await doc(inv.id || inv._id)).zatca.overdueAlertedAt, undefined, 'not yet at 11 hours');
      dev.advanceClock(12);
      const r = await S.runZatcaJob();
      assert.ok(r.overdueAlerts >= 1);
      await S.runZatcaJob();
    } finally {
      console.error = orig;
    }
    const d = await doc(inv.id || inv._id);
    assert.ok(d.zatca.overdueAlertedAt);
    assert.equal(logged.filter((l) => l.includes('[SUPPORT]') && l.includes(d.number)).length, 1, 'support is told once');
    assert.equal(await M.AuditLog.countDocuments({ invoiceId: d._id, action: 'zatca.overdue_alert' }), 1);
    const s = await call('GET', '/api/zatca/phase2', A.owner);
    assert.ok(s.body.stats.overdue >= 1, 'the owner sees it in the app');
    // once ZATCA is back it is still sent
    dev.setUnreachable(false);
    await S.runZatcaJob({ now: new Date(Date.now() + 40 * 3600000) });
    assert.equal((await doc(d._id)).zatca.status, 'reported');
  });

  it('after the trial ends, documents already issued are still sent', async () => {
    const inv = await issueSimplified();
    await M.Company.updateOne({ _id: A.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() - 86400000) } });
    assert.equal((await call('POST', '/api/invoices', A.owner, { invoiceType: 'simplified', lines: [line()], issue: true })).status, 403, 'no new documents');
    await run(at(0));
    assert.equal((await doc(inv.id || inv._id)).zatca.status, 'reported');
    await M.Company.updateOne({ _id: A.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() + 86400000 * 5) } });
  });

  it('the ZATCA activity lists every exchange for the owner only, with no key, secret or document inside', async () => {
    queue.push(answer({ httpStatus: 503, outcome: 'retry', note: 'ZATCA answered 503.' }));
    queue.push(answer({ httpStatus: 202, outcome: 'accepted', warnings: [msg('BR-CO-17', 'VAT category tax amount (BT-117) = VAT category taxable amount (BT-116) x (VAT category rate (BT-119) / 100), rounded to two decimals.', 'WARNING', 'EN_16931')] }));
    const inv = await issueSimplified();
    await run(at(0));
    await run(at(5));
    const r = await call('GET', `${clientFor(inv)}/zatca-activity`, A.owner);
    assert.equal(r.status, 200);
    assert.equal(r.body.exchanges.length, 2);
    assert.deepEqual(r.body.exchanges.map((e) => [e.attempt, e.httpStatus, e.result]), [[1, 503, 'retry'], [2, 202, 'accepted']]);
    assert.ok(r.body.exchanges.every((e) => e.requestAt && e.responseAt && e.channel === 'reporting'));
    assert.match(r.body.exchanges[1].messages[0].en, /rounding rules/);
    assert.equal((await call('GET', `${clientFor(inv)}/zatca-activity`, A.cashier)).status, 403);
    assert.equal((await call('GET', `${clientFor(inv)}/zatca-activity`, B.owner)).status, 404, 'another company sees nothing');
  });

  it('no private key, secret or code is in any exchange, audit entry, document answer or log', async () => {
    const ob = await M.ZatcaOnboarding.findOne({ companyId: A.owner.companyId }).select('+privateKeyEncrypted +productionSecretEncrypted +complianceSecretEncrypted');
    const { decryptSecret } = await import('./secretBox.js');
    const pem = decryptSecret(ob.privateKeyEncrypted);
    const keyBody = pem.split('\n').find((l) => l.length > 40);
    const bad = [keyBody, SECRET_MARK, 'compliance-secret-value-123', 'ZX9-OTP-4417', 'PRIVATE KEY'];
    const logged = [];
    const orig = [console.log, console.error, console.warn];
    console.log = console.error = console.warn = (...a) => logged.push(a.join(' '));
    try {
      await issueStandard();
      await run(at(0));
    } finally {
      [console.log, console.error, console.warn] = orig;
    }
    const dump = JSON.stringify({
      exchanges: await M.ZatcaExchange.find().lean(),
      audit: await M.AuditLog.find().lean(),
      invoices: (await M.Invoice.find().select('-zatca.xml -zatca.clearedXml').lean()),
      logged,
    });
    for (const needle of bad) assert.ok(!dump.includes(needle), `found: ${needle.slice(0, 12)}…`);
    const list = await call('GET', '/api/invoices', A.owner);
    for (const needle of bad) assert.ok(!JSON.stringify(list.body).includes(needle));
    // the stored secrets are not readable either
    assert.ok(!ob.privateKeyEncrypted.includes('PRIVATE KEY'));
    assert.ok(!ob.productionSecretEncrypted.includes(SECRET_MARK));
  });

  // ---------------------------------------------------------------- statuses, filter, stats, Phase 1, switches

  it('the list filters by Draft, Pending, Cleared, Reported, Rejected; the ZATCA numbers count them; Phase 1 keeps Draft and Issued', async () => {
    await M.Invoice.deleteMany({ companyId: A.owner.companyId });
    await M.Invoice.deleteMany({ companyId: B.owner.companyId });
    await issueSimplified(); // -> Reported
    await issueStandard(); // -> Cleared
    await issueSimplified(); // -> Rejected
    queue.push(undefined);
    queue.length = 0;
    queue.push((req, xml) => answer({ outcome: 'accepted' }));
    queue.push((req, xml) => answer({ outcome: 'accepted', clearedXml: clearedFrom(xml) }));
    queue.push(() => answer({ httpStatus: 400, outcome: 'rejected', errors: [msg('BR-KSA-17', 'x')] }));
    await run(at(0));
    dev.setUnreachable(true);
    await issueSimplified(); // -> Pending (ZATCA unreachable)
    await run(at(1));
    dev.setUnreachable(false);
    const draft = await call('POST', '/api/invoices', A.owner, { invoiceType: 'simplified', lines: [line()] });
    const count = async (status) => (await call('GET', `/api/invoices?status=${status}`, A.owner)).body.invoices.length;
    assert.equal(await count('reported'), 1);
    assert.equal(await count('cleared'), 1);
    assert.equal(await count('pending'), 1);
    assert.equal(await count('rejected'), 1);
    assert.equal(await count('draft'), 1);
    assert.equal(draft.status, 201);
    const stats = (await call('GET', '/api/zatca/phase2', A.owner)).body.stats;
    assert.deepEqual([stats.pending, stats.rejected, stats.cleared, stats.reported], [1, 1, 1, 1]);
    assert.ok(stats.lastSubmittedAt);
    // company B: Phase 1, as before
    const p1 = await call('POST', '/api/invoices', B.owner, { invoiceType: 'simplified', lines: [line()], issue: true });
    assert.equal(p1.status, 201);
    assert.equal(p1.body.invoice.zatca, undefined);
    assert.equal(p1.body.invoice.share.allowed, true);
    const l1 = await call('GET', '/api/invoices', B.owner);
    assert.equal(l1.body.invoices[0].zatcaStatus, null);
    assert.equal(l1.body.invoices[0].status, 'issued');
    assert.equal((await call('GET', `/api/invoices?status=issued`, B.owner)).body.invoices.length, 1);
  });

  it('the testing switches do nothing on a deployed server, and the development address is closed', async () => {
    for (const set of [{ NODE_ENV: 'production' }, { STAGING: 'true' }, { VERCEL: '1' }]) {
      const saved = {};
      for (const k of Object.keys(set)) { saved[k] = process.env[k]; process.env[k] = set[k]; }
      try {
        assert.throws(() => dev.setUnreachable(true), /not available on a deployed server/);
        assert.throws(() => dev.advanceClock(12), /not available on a deployed server/);
        assert.equal(dev.isUnreachable(), false);
        assert.ok(Math.abs(dev.now() - Date.now()) < 1000);
      } finally {
        for (const k of Object.keys(set)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
      }
    }
    assert.equal((await call('GET', '/api/dev/zatca', null)).status, 403);
    assert.equal((await call('POST', '/api/dev/zatca/unreachable', null, { on: true })).status, 403);
  });

  it('the scheduled address needs the secret: 401 with none set, 401 with a wrong one, and runs the job with the right one', async () => {
    const saved = process.env.CRON_SECRET;
    try {
      delete process.env.CRON_SECRET;
      assert.equal((await fetch(`${base}/api/cron/zatca`)).status, 401);
      process.env.CRON_SECRET = 'a-long-test-secret-value-1234';
      assert.equal((await fetch(`${base}/api/cron/zatca`)).status, 401);
      assert.equal((await fetch(`${base}/api/cron/zatca`, { headers: { Authorization: 'Bearer wrong' } })).status, 401);
      const ok = await fetch(`${base}/api/cron/zatca`, { headers: { Authorization: 'Bearer a-long-test-secret-value-1234' } });
      assert.equal(ok.status, 200);
      assert.equal(typeof (await ok.json()).sending, 'object');
      assert.equal((await fetch(`${base}/api/cron/zatca?secret=a-long-test-secret-value-1234`)).status, 401, 'a secret in the address does not count');
    } finally {
      if (saved === undefined) delete process.env.CRON_SECRET; else process.env.CRON_SECRET = saved;
    }
  });

  it('two runs of the job at the same moment: the second exits at once and nothing is sent twice', async () => {
    await M.Invoice.deleteMany({ companyId: A.owner.companyId }); // nothing left over from earlier tests
    const a1 = await issueSimplified();
    const a2 = await issueSimplified();
    delayMs = 300;
    const out = await Promise.all([S.runZatcaJob({ now: at(0) }), S.runZatcaJob({ now: at(0) }), S.runZatcaJob({ now: at(0) })]);
    assert.equal(out.filter((r) => r.skipped).length, 2, 'only one run did the work ' + JSON.stringify(out));
    assert.equal(calls.length, 2);
    assert.equal(new Set(calls.map((c) => c.uuid)).size, 2);
    // the lock is in the database, so another copy of the server is held off too
    const col = mongoose.connection.collection('zatca_job_locks');
    await col.updateOne({ _id: 'zatca-send-job' }, { $set: { until: new Date(Date.now() + 60000) } }, { upsert: true });
    assert.equal((await S.runZatcaJob({ now: at(0) })).skipped, true);
    await col.updateOne({ _id: 'zatca-send-job' }, { $set: { until: new Date(0) } });
    assert.ok(a1 && a2);
  });

  it('a run stops sending when its time is up, and the next run carries on in order', async () => {
    await M.Invoice.deleteMany({ companyId: A.owner.companyId });
    const ids = [];
    for (let i = 0; i < 4; i += 1) ids.push((await issueSimplified()).id);
    delayMs = 250;
    const first = await S.runZatcaJob({ now: at(0), budgetMs: 600 });
    assert.equal(first.stoppedForTime, true);
    assert.ok(calls.length >= 1 && calls.length < 4, `sent ${calls.length}`);
    const sentFirst = calls.length;
    delayMs = 0;
    await S.runZatcaJob({ now: at(0) });
    assert.equal(calls.length, 4);
    const docs = await Promise.all(ids.map((i) => doc(i)));
    assert.deepEqual(calls.map((c) => c.uuid), docs.map((d) => d.uuid), 'in order, none twice');
    assert.ok(sentFirst < 4);
  });

  it('two senders at the same moment never send one document twice', async () => {
    const inv = await issueSimplified();
    delayMs = 200;
    await Promise.all([S.sendOne(inv.id || inv._id, { now: at(0) }), S.sendOne(inv.id || inv._id, { now: at(0) }), S.sendOne(inv.id || inv._id, { now: at(0) })]);
    assert.equal(calls.length, 1);
  });

  // ---------------------------------------------------------------- the wizard

  it('the setup asks for the industry before the certificate request, and writes it into the request', async () => {
    const { industryProblem } = await import('./onboarding.js');
    assert.match(industryProblem(''), /Enter your industry/);
    assert.match(industryProblem('x'), /2 to 100/);
    assert.match(industryProblem('صناعة'), /English/);
    assert.equal(industryProblem('Retail & wholesale (food)'), '');
    const { csrFields } = await import('./csr.js');
    assert.equal(csrFields({ crNumber: '1', vatNumber: '399999999900003', legalNameEn: 'X', industry: 'Restaurants' }).industry, 'Restaurants');
    const c = await M.Company.findById(A.owner.companyId);
    assert.equal(c.industry, 'Retail', 'saved from the setup');
    const csr = buildCsr({ company: c, privateKeyPem: (await import('./keys.js')).generateSigningKeyPair().privateKeyPem, environment: 'sandbox' });
    assert.ok(Buffer.from(String(await csr).replace(/-----[A-Z ]+-----|\s/g, ''), 'base64').includes(Buffer.from('Retail')), 'the real industry is in the request');
    assert.ok(!Buffer.from(String(await csr).replace(/-----[A-Z ]+-----|\s/g, ''), 'base64').includes(Buffer.from('Business activities')));
  });
});

describe('ZATCA messages in plain language', () => {
  it('marks only ZATCA\'s test-environment notes as sandbox notes, and explains the CR number warnings', async () => {
    const { explainMessage } = await import('./messages.js');
    const w = (code, message = 'x') => explainMessage({ code, message, type: 'WARNING' });
    assert.equal(w('certificate-issuer-name').sandbox, true);
    assert.equal(w('invalid-signing-certificate').sandbox, true, 'a warning about the signing certificate is a sandbox note');
    assert.equal(explainMessage({ code: 'invalid-signing-certificate', message: 'x', type: 'ERROR' }).sandbox, false, 'as an error it is a real problem');
    for (const code of ['BR-KSA-98', 'BR-KSA-F-08', 'BR-KSA-F-13', 'something-new']) assert.equal(w(code).sandbox, false, code);
    assert.match(w('BR-KSA-F-08').en, /10 digits/);
    assert.match(w('BR-KSA-F-13').ar, /10 أرقام/);
    assert.equal(w('something-new').id, 'other');
  });

  it('explains the common codes in Arabic and English, points to the field, and shows unknown ones as ZATCA wrote them', async () => {
    const { explainMessage } = await import('./messages.js');
    const cases = [
      ['invalid-digital-signature', 'Invalid digital signature', /digital signature/],
      ['certificate-expired', 'The certificate has expired', /certificate has expired/],
      ['KSA-13', 'PIH is inValid', /previous-invoice hash/],
      ['invalid-invoice-hash', 'The invoice hash API body does not match the (calculated) Hash of the XML', /fingerprint/],
      ['BR-CO-15', 'Invoice total amount with VAT (BT-112) = ...', /rounding/],
      ['BR-KSA-EN16931-11', 'x', /rounding/],
      ['certificate-permissions', 'User only allowed to use the vat number that exists in the authentication certificate', /399999999900003/],
      ['BR-KSA-17', 'Debit and credit note must contain the reason (KSA-10)', /why it was issued/],
      ['BR-KSA-56', 'the billing reference ID (BT-25) is mandatory', /invoice it belongs to/],
      ['BR-KSA-37', 'The seller address building number must contain 4 digits.', /company’s address/],
      ['BR-KSA-66', 'Seller postal code (BT-38) must be 5 digits.', /company’s address/],
      ['BR-KSA-63', 'If the buyer country code is SA, these fields are mandatory', /customer’s address/],
      ['BR-KSA-67', 'Buyer postal code must be 5 digits', /customer’s address/],
      ['', 'Invoice was already Reported successfully earlier.', /already has this document/],
    ];
    for (const [code, message, expected] of cases) {
      const m = explainMessage({ type: 'ERROR', code, message });
      assert.match(m.en, expected, code);
      assert.ok(/[\u0600-\u06FF]/.test(m.ar), `${code}: Arabic`);
      assert.equal(m.original, message);
    }
    assert.match(explainMessage({ code: 'BR-KSA-37', message: 'x' }).fieldEn, /Company settings/);
    assert.match(explainMessage({ code: 'BR-KSA-63', message: 'x' }).fieldEn, /Customer/);
    const other = explainMessage({ type: 'ERROR', code: 'SOMETHING-NEW', message: 'A message nobody has seen' });
    assert.match(other.en, /See ZATCA’s message below/);
    assert.equal(other.original, 'A message nobody has seen');
  });
});
