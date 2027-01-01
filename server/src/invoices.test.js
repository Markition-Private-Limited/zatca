// Integration tests for invoices, notes, QR, PDF, sharing, lists, dashboard and reports. They need a real
// MongoDB; point TEST_MONGO_URI at a database whose name contains "test". This file uses its own database
// (the name plus "_invoices"), so it can run next to the other test files. Without TEST_MONGO_URI they are skipped.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import ExcelJS from 'exceljs';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = !BASE_URI;
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_invoices$2') : '';

const PNG_1X1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

describe('Invoices, notes, QR, PDF, sharing and reports', { skip }, () => {
  let server, base, M, tokenFor, decodeQr;
  const A = {};
  const B = {};
  let custA, itemStd, itemZero;

  async function call(method, path, who, body, { raw = false, headers = {} } = {}) {
    const res = await fetch(base + path, {
      method,
      headers: { ...(raw ? {} : { 'Content-Type': 'application/json' }), ...(who ? { Authorization: `Bearer ${who.token}` } : {}), ...headers },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    const type = res.headers.get('content-type') || '';
    let out;
    if (type.includes('application/json')) out = await res.json().catch(() => null);
    else out = Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: out, type, headers: res.headers };
  }

  const line = (extra = {}) => ({ nameEn: 'Consulting', nameAr: 'استشارات', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard', ...extra });
  const simplified = (lines = [line()], extra = {}) => ({ invoiceType: 'simplified', lines, ...extra });
  const standardBody = (lines = [line()], extra = {}) => ({
    invoiceType: 'standard',
    buyer: {
      nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003',
      address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' },
    },
    lines,
    ...extra,
  });
  const issueNow = async (who, body) => {
    const r = await call('POST', '/api/invoices', who, { ...body, issue: true });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    return r.body.invoice;
  };

  before(async () => {
    const dbName = new URL(URI).pathname.slice(1);
    assert.match(dbName, /test/i, 'TEST_MONGO_URI must point at a database with "test" in its name');
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();

    const { createApp } = await import('./app.js');
    const { User } = await import('./models/User.js');
    const { Company } = await import('./models/Company.js');
    const { Customer } = await import('./models/Customer.js');
    const { Item } = await import('./models/Item.js');
    const { Invoice } = await import('./models/Invoice.js');
    const { AuditLog } = await import('./models/AuditLog.js');
    const { signAuthToken } = await import('./utils/tokens.js');
    ({ decodePhase1Qr: decodeQr } = await import('./utils/qr.js'));
    M = { User, Company, Customer, Item, Invoice, AuditLog };
    await Invoice.init();

    server = createApp().listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
    tokenFor = signAuthToken;

    for (const [who, email] of [[A, 'owner-a@example.com'], [B, 'owner-b@example.com']]) {
      const res = await call('POST', '/api/auth/signup', null, { email, mobile: '0500000001', password: 'password123' });
      assert.equal(res.status, 201);
      who.owner = await User.findOne({ email });
    }
    for (const role of ['accountant', 'viewer', 'cashier']) {
      A[role] = await User.create({ email: `${role}-a@example.com`, mobile: '0500000002', passwordHash: await User.hashPassword('password123'), companyId: A.owner.companyId, role, status: 'active' });
    }
    A.cashier2 = await User.create({ email: 'cashier2-a@example.com', mobile: '0500000003', passwordHash: await User.hashPassword('password123'), companyId: A.owner.companyId, role: 'cashier', status: 'active' });
    for (const who of [A.owner, A.accountant, A.viewer, A.cashier, A.cashier2, B.owner]) who.token = tokenFor(who);

    // complete seller details for both companies
    for (const [who, vat, nameEn, nameAr] of [[A, '300000000000003', 'Al Manar Trading', 'المنار للتجارة'], [B, '399999999999993', 'Other Co', 'شركة أخرى']]) {
      const r = await call('PUT', '/api/company', who.owner, {
        legalNameEn: nameEn, legalNameAr: nameAr, vatNumber: vat, crNumber: '1010000000',
        address: { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' },
      });
      assert.equal(r.status, 200, JSON.stringify(r.body));
    }

    const c = await call('POST', '/api/customers', A.owner, {
      type: 'business', nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
      buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678', email: 'buyer@example.com',
    });
    assert.equal(c.status, 201, JSON.stringify(c.body));
    custA = c.body.customer;
    itemStd = (await call('POST', '/api/items', A.owner, { nameEn: 'Consulting', nameAr: 'استشارات', code: 'C-1', unit: 'hour', unitPrice: 250, vatCategory: 'standard' })).body.item;
    itemZero = (await call('POST', '/api/items', A.owner, { nameEn: 'Export freight', nameAr: 'شحن تصدير', code: 'X-1', unitPrice: 200, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' })).body.item;
  });

  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  // ------------------------------------------------------------ totals
  describe('lines and totals', () => {
    it('totals a standard invoice with 3 lines, a discount and mixed VAT categories to 2 decimals, the same on every read', async () => {
      const body = standardBody([
        line({ nameEn: 'A', quantity: 3, unitPrice: 100, discount: 10 }), // 290.00 + 43.50 VAT
        line({ nameEn: 'B', quantity: 2, unitPrice: 49.99, discount: 0.33 }), // 99.65 + 14.95 VAT (14.9475 rounds up)
        line({ nameEn: 'C', quantity: 1.5, unitPrice: 200, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' }), // 300.00, no VAT
      ]);
      const inv = await issueNow(A.owner, body);
      assert.deepEqual(inv.lines.map((l) => l.taxableAmount), [290, 99.65, 300]);
      assert.deepEqual(inv.lines.map((l) => l.vatAmount), [43.5, 14.95, 0]);
      assert.deepEqual(inv.lines.map((l) => l.lineTotal), [333.5, 114.6, 300]);
      assert.equal(inv.totals.grossTotal, 699.98);
      assert.equal(inv.totals.totalDiscount, 10.33);
      assert.equal(inv.totals.subtotal, 689.65);
      assert.equal(inv.totals.totalVat, 58.45);
      assert.equal(inv.totals.grandTotal, 748.1);
      assert.deepEqual(inv.totals.byCategory.standard, { taxable: 389.65, vat: 58.45, ratePercent: 15 });
      assert.deepEqual(inv.totals.byCategory.zero_rated, { taxable: 300, vat: 0, ratePercent: 0 });
      assert.deepEqual(inv.totals.byCategory.exempt, { taxable: 0, vat: 0, ratePercent: 0 });
      const again = (await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice;
      assert.deepEqual(again.totals, inv.totals);
    });

    it('ignores any totals or VAT figures the client sends: the server\'s figures are final', async () => {
      const r = await call('POST', '/api/invoices', A.owner, { ...simplified([line({ unitPrice: 100, vatAmount: 0, lineTotal: 1, taxableAmount: 5 })]), totals: { grandTotal: 1 } });
      assert.equal(r.status, 201);
      assert.equal(r.body.invoice.totals.grandTotal, 115);
      assert.equal(r.body.invoice.lines[0].vatAmount, 15);
    });

    it('takes the rate from the central platform setting', async () => {
      await call('GET', '/api/vat', A.owner); // makes sure the setting exists
      await M.Company.db.collection('platformsettings').updateOne({ key: 'vat' }, { $set: { 'value.standardRate': 5 } });
      try {
        const r = await call('POST', '/api/invoices', A.owner, simplified([line({ unitPrice: 200 })]));
        assert.equal(r.body.invoice.totals.totalVat, 10);
        assert.equal(r.body.invoice.totals.byCategory.standard.ratePercent, 5);
      } finally {
        await M.Company.db.collection('platformsettings').updateOne({ key: 'vat' }, { $set: { 'value.standardRate': 15 } });
      }
    });

    it('refuses bad lines with a message beside the right field', async () => {
      const r = await call('POST', '/api/invoices', A.owner, simplified([
        line({ quantity: 0 }),
        line({ unitPrice: -1 }),
        line({ quantity: 1, unitPrice: 10, discount: 11 }),
        line({ vatCategory: 'zero_rated' }),
        line({ vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-32' }), // a zero-rated reason on an exempt line
        line({ nameEn: '', nameAr: '' }),
        line({ vatCategory: 'bogus' }),
      ]));
      assert.equal(r.status, 400);
      const f = r.body.fields;
      assert.ok(f['lines.0.quantity'] && f['lines.1.unitPrice'] && f['lines.2.discount'] && f['lines.3.exemptionReasonCode'] && f['lines.4.exemptionReasonCode'] && f['lines.5.nameEn'] && f['lines.6.vatCategory'], JSON.stringify(f));
      assert.equal((await call('POST', '/api/invoices', A.owner, simplified([]))).status, 400);
    });

    it('can build a line from a saved item, and a later price change never touches an issued invoice', async () => {
      const inv = await issueNow(A.owner, simplified([{ itemId: itemStd._id || itemStd.id, quantity: 2 }]));
      assert.equal(inv.lines[0].unitPrice, 250);
      assert.equal(inv.lines[0].nameEn, 'Consulting');
      assert.equal(inv.totals.grandTotal, 575);
      await call('PUT', `/api/items/${itemStd._id || itemStd.id}`, A.owner, { nameEn: 'Consulting (renamed)', nameAr: 'استشارات', code: 'C-1', unit: 'hour', unitPrice: 999, vatCategory: 'standard' });
      const after = (await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice;
      assert.equal(after.lines[0].unitPrice, 250);
      assert.equal(after.lines[0].nameEn, 'Consulting');
      assert.equal(after.totals.grandTotal, 575);
      await call('PUT', `/api/items/${itemStd._id || itemStd.id}`, A.owner, { nameEn: 'Consulting', nameAr: 'استشارات', code: 'C-1', unit: 'hour', unitPrice: 250, vatCategory: 'standard' });
    });
  });

  // ------------------------------------------------------------ types and buyer rules
  describe('invoice types', () => {
    it('refuses a standard invoice without the buyer\'s name, VAT number or full address, and accepts a complete one', async () => {
      const r = await call('POST', '/api/invoices', A.owner, { invoiceType: 'standard', lines: [line()], buyer: { nameEn: '' } });
      assert.equal(r.status, 400);
      for (const k of ['buyer.nameEn', 'buyer.vatNumber', 'buyer.address.buildingNumber', 'buyer.address.streetName', 'buyer.address.district', 'buyer.address.city', 'buyer.address.postalCode']) {
        assert.ok(r.body.fields[k], `${k} should be reported`);
      }
      assert.ok(!r.body.fields['buyer.address.additionalNumber'], 'the additional number is optional');
      // ... but when it is filled in, it must be 4 digits; and a buyer CR number must be 10 digits
      const odd = standardBody([line()]);
      odd.buyer.address.additionalNumber = '12';
      assert.ok((await call('POST', '/api/invoices', A.owner, odd)).body.fields['buyer.address.additionalNumber']);
      const noPlot = standardBody([line()]);
      noPlot.buyer.address.additionalNumber = '';
      assert.equal((await call('POST', '/api/invoices', A.owner, noPlot)).status, 201);
      const cr = standardBody([line()]);
      cr.buyer.idType = 'CRN';
      cr.buyer.idNumber = '123';
      assert.match((await call('POST', '/api/invoices', A.owner, cr)).body.fields['buyer.idNumber'], /10 digits/);
      cr.buyer.idNumber = '1010123456';
      assert.equal((await call('POST', '/api/invoices', A.owner, cr)).status, 201);
      const bad = standardBody([line()]);
      bad.buyer.vatNumber = '12345';
      assert.ok((await call('POST', '/api/invoices', A.owner, bad)).body.fields['buyer.vatNumber']);
      assert.equal((await call('POST', '/api/invoices', A.owner, standardBody())).status, 201);
    });

    it('checks the CR number before saving (exactly 10 digits, as ZATCA wants), and the additional number is optional', async () => {
      const address = { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' };
      const profile = (o = {}) => ({ legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber: '300000000000003', crNumber: '1010000000', address, ...o });
      for (const bad of ['123', '10100100001', 'ABCDEFGHIJ', '١٠١٠٠١٠٠٠٠', '101001000a', '1010 10000']) {
        const r = await call('PUT', '/api/company', A.owner, profile({ crNumber: bad }));
        assert.equal(r.status, 400, `CR ${JSON.stringify(bad)} was accepted`);
        assert.match(r.body.fields.crNumber, /10 digits/);
      }
      assert.equal((await call('PUT', '/api/company', A.owner, profile({ crNumber: ' 1010000000 ' }))).status, 200, 'spaces around it are trimmed');
      // an empty additional number is fine for the seller; a wrong one is not
      const noPlot = await call('PUT', '/api/company', A.owner, profile({ address: { ...address, additionalNumber: '' } }));
      assert.equal(noPlot.status, 200, JSON.stringify(noPlot.body));
      assert.deepEqual(noPlot.body.company.addressProblems, {});
      assert.equal(noPlot.body.company.isProfileComplete, true);
      assert.ok((await call('PUT', '/api/company', A.owner, profile({ address: { ...address, additionalNumber: '12' } }))).body.fields['address.additionalNumber']);
      assert.equal((await call('PUT', '/api/company', A.owner, profile())).status, 200);
      // a new, empty company has no address problems to show; a saved address that breaks a rule does
      const { Company } = await import('./models/Company.js');
      assert.deepEqual(new Company({}).addressRuleProblems(), {});
      assert.deepEqual(Object.keys(new Company({ address: { buildingNumber: '12' } }).addressRuleProblems()), ['buildingNumber']);
      // a customer's CR number
      const cust = (o) => ({ type: 'business', nameEn: 'CR Customer', vatNumber: '300000000000003', idType: 'CRN', buildingNumber: '1234', streetName: 'S', district: 'D', city: 'Riyadh', postalCode: '12211', ...o });
      assert.match((await call('POST', '/api/customers', A.owner, cust({ idNumber: '12345' }))).body.fields.idNumber, /10 digits/);
      assert.equal((await call('POST', '/api/customers', A.owner, cust({ idNumber: '1010123456', additionalNumber: '' }))).status, 201, 'a business customer without an additional number is fine');
    });

    it('accepts a simplified invoice with no buyer details at all, and still checks a VAT number if one is typed', async () => {
      const inv = await issueNow(A.cashier, simplified());
      assert.equal(inv.invoiceType, 'simplified');
      assert.equal(inv.buyer.nameEn, '');
      const bad = await call('POST', '/api/invoices', A.cashier, simplified([line()], { buyer: { vatNumber: '123' } }));
      assert.equal(bad.status, 400);
    });

    it('uses a saved customer\'s details, and refuses a deactivated one or another company\'s', async () => {
      const inv = await issueNow(A.owner, { invoiceType: 'standard', customerId: custA._id || custA.id, lines: [line()] });
      assert.equal(inv.buyer.nameEn, 'Al Noor Trading');
      assert.equal(inv.buyer.address.city, 'Riyadh');
      assert.equal(String(inv.customerId), String(custA._id || custA.id));
      // a customer of company B can't be used by company A
      const other = (await call('POST', '/api/customers', B.owner, { type: 'individual', nameEn: 'Someone' })).body.customer;
      const r = await call('POST', '/api/invoices', A.owner, { invoiceType: 'simplified', customerId: other._id || other.id, lines: [line()] });
      assert.equal(r.status, 400);
      assert.ok(r.body.fields.customerId);
    });

    it('keeps an issued invoice\'s buyer and seller copy even when the customer and company change later', async () => {
      const inv = await issueNow(A.owner, { invoiceType: 'standard', customerId: custA._id || custA.id, lines: [line()] });
      await call('PUT', `/api/customers/${custA._id || custA.id}`, A.owner, {
        type: 'business', nameEn: 'Renamed Co', nameAr: 'اسم جديد', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
        buildingNumber: '9999', streetName: 'New Street', district: 'Olaya', city: 'Jeddah', postalCode: '12211', additionalNumber: '5678',
      });
      await call('PUT', '/api/company', A.owner, { legalNameEn: 'Renamed Seller' });
      const after = (await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice;
      assert.equal(after.buyer.nameEn, 'Al Noor Trading');
      assert.equal(after.buyer.address.city, 'Riyadh');
      assert.equal(after.seller.nameEn, 'Al Manar Trading');
      await call('PUT', '/api/company', A.owner, { legalNameEn: 'Al Manar Trading' });
      await call('PUT', `/api/customers/${custA._id || custA.id}`, A.owner, {
        type: 'business', nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
        buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678', email: 'buyer@example.com',
      });
    });

    it('cannot issue until the seller details are complete', async () => {
      const draft = (await call('POST', '/api/invoices', B.owner, simplified())).body.invoice;
      await M.Company.updateOne({ _id: B.owner.companyId }, { $set: { crNumber: '' } });
      const r = await call('POST', `/api/invoices/${draft.id}/issue`, B.owner);
      assert.equal(r.status, 409);
      assert.equal(r.body.code, 'PROFILE_INCOMPLETE');
      assert.equal((await call('POST', '/api/invoices', B.owner, simplified())).status, 409, 'and a new one can\'t even be started');
      await M.Company.updateOne({ _id: B.owner.companyId }, { $set: { crNumber: '1010000000' } });
      assert.equal((await call('POST', `/api/invoices/${draft.id}/issue`, B.owner)).status, 200);
    });
  });

  // ------------------------------------------------------------ drafts, numbering, locking
  describe('drafts, numbers and locking', () => {
    it('a draft has no number, can be edited and deleted', async () => {
      const d = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      assert.equal(d.status, 'draft');
      assert.ok(!d.number && !d.qr && !d.uuid);
      const e = await call('PUT', `/api/invoices/${d.id}`, A.owner, simplified([line({ quantity: 4 })], { reference: 'PO-1' }));
      assert.equal(e.status, 200);
      assert.equal(e.body.invoice.totals.grandTotal, 460);
      assert.equal(e.body.invoice.reference, 'PO-1');
      assert.equal((await call('DELETE', `/api/invoices/${d.id}`, A.owner)).status, 200);
      assert.equal((await call('GET', `/api/invoices/${d.id}`, A.owner)).status, 404);
    });

    it('issues with a number, a unique id, the exact time, copies of seller and buyer, all lines, totals and a QR code', async () => {
      const before = Date.now();
      const inv = await issueNow(A.owner, standardBody([line(), line({ nameEn: 'Second' })]));
      assert.match(inv.number, /^INV-\d{6}$/);
      assert.equal(inv.status, 'issued');
      assert.match(inv.uuid, /^[0-9a-f-]{36}$/);
      const t = new Date(inv.issuedAt).getTime();
      assert.ok(t >= before - 1000 && t <= Date.now() + 1000);
      assert.equal(inv.seller.vatNumber, '300000000000003');
      assert.equal(inv.seller.address.city, 'Riyadh');
      assert.equal(inv.buyer.vatNumber, '300000000000003');
      assert.equal(inv.lines.length, 2);
      assert.ok(inv.qr);
    });

    it('two users issuing at the same moment get consecutive numbers, with no duplicate and no gap', async () => {
      const N = 14;
      const drafts = [];
      for (let i = 0; i < N; i += 1) {
        const who = i % 2 ? A.owner : A.cashier;
        drafts.push({ who, id: (await call('POST', '/api/invoices', who, simplified([line({ unitPrice: 10 + i })]))).body.invoice.id });
      }
      const results = await Promise.all(drafts.map((d) => call('POST', `/api/invoices/${d.id}/issue`, d.who)));
      assert.ok(results.every((r) => r.status === 200), JSON.stringify(results.filter((r) => r.status !== 200).map((r) => r.body)));
      const seqs = results.map((r) => Number(r.body.invoice.number.split('-')[1])).sort((a, b) => a - b);
      assert.equal(new Set(seqs).size, N, 'no duplicates');
      for (let i = 1; i < seqs.length; i += 1) assert.equal(seqs[i], seqs[i - 1] + 1, `gap after ${seqs[i - 1]}`);
    });

    it('issuing the same draft twice at once numbers it once, and the company\'s whole run stays gap-free', async () => {
      const d = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      const [x, y] = await Promise.all([call('POST', `/api/invoices/${d.id}/issue`, A.owner), call('POST', `/api/invoices/${d.id}/issue`, A.owner)]);
      assert.deepEqual([x.status, y.status].sort(), [200, 409]);
      const all = await M.Invoice.find({ companyId: A.owner.companyId, sequence: { $type: 'number' } }).sort({ sequence: 1 }).select('sequence');
      all.forEach((doc, i) => assert.equal(doc.sequence, i + 1));
    });

    it('credit notes, debit notes and invoices share one run of numbers, and each company has its own', async () => {
      const a = await issueNow(A.owner, simplified());
      const cn = await call('POST', `/api/invoices/${a.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line()] });
      const dn = await call('POST', `/api/invoices/${a.id}/notes`, A.owner, { docType: 'debit_note', reasonCode: '4', lines: [line()] });
      const n = (x) => Number(x.split('-')[1]);
      assert.match(cn.body.invoice.number, /^CN-\d{6}$/);
      assert.match(dn.body.invoice.number, /^DN-\d{6}$/);
      assert.equal(n(cn.body.invoice.number), n(a.number) + 1);
      assert.equal(n(dn.body.invoice.number), n(a.number) + 2);
      const b = await issueNow(B.owner, simplified());
      assert.ok(n(b.number) < n(a.number), 'company B has its own run');
    });

    it('locks an issued invoice: edit and delete are refused on direct request, and every attempt is logged', async () => {
      const inv = await issueNow(A.owner, simplified());
      const snapshot = JSON.stringify((await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice);
      for (const method of ['PUT', 'PATCH']) {
        const r = await call(method, `/api/invoices/${inv.id}`, A.owner, simplified([line({ unitPrice: 1 })]));
        assert.equal(r.status, 409);
      }
      assert.equal((await call('DELETE', `/api/invoices/${inv.id}`, A.owner)).status, 409);
      assert.equal((await call('POST', `/api/invoices/${inv.id}/issue`, A.owner)).status, 409);
      assert.equal(JSON.stringify((await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice), snapshot);
      const logs = await M.AuditLog.find({ invoiceId: inv.id, action: { $in: ['invoice.edit_refused', 'invoice.delete_refused'] } });
      assert.equal(logs.filter((l) => l.action === 'invoice.edit_refused').length, 2);
      assert.equal(logs.filter((l) => l.action === 'invoice.delete_refused').length, 1);
      assert.ok(logs.every((l) => String(l.userId) === String(A.owner._id) && l.companyId.equals(A.owner.companyId)));
    });

    it('there is no voiding: a void or cancel request is refused and logged, and a status change is refused', async () => {
      const inv = await issueNow(A.owner, simplified());
      for (const action of ['void', 'cancel']) {
        for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
          assert.equal((await call(method, `/api/invoices/${inv.id}/${action}`, A.owner)).status, 409);
        }
      }
      assert.equal((await call('PATCH', `/api/invoices/${inv.id}`, A.owner, { status: 'cancelled' })).status, 409);
      const after = (await call('GET', `/api/invoices/${inv.id}`, A.owner)).body.invoice;
      assert.equal(after.status, 'issued');
      assert.ok((await M.AuditLog.countDocuments({ invoiceId: inv.id, action: 'invoice.void_refused' })) >= 8);
    });

    it('the model itself refuses to change an issued document', async () => {
      const inv = await issueNow(A.owner, simplified());
      const doc = await M.Invoice.findById(inv.id);
      doc.lines[0].quantity = 99;
      await assert.rejects(() => doc.save(), /cannot be changed/);
      const d2 = await M.Invoice.findById(inv.id);
      d2.status = 'draft';
      await assert.rejects(() => d2.save(), /cannot be changed/);
    });

    it('only ever shows Draft or Issued (never a Phase 2 status)', async () => {
      const r = await call('GET', '/api/invoices?limit=200', A.owner);
      assert.ok(r.body.invoices.every((i) => ['draft', 'issued'].includes(i.status)));
      assert.deepEqual(M.Invoice.schema.path('status').enumValues, ['draft', 'issued']);
    });
  });

  // ------------------------------------------------------------ credit and debit notes
  describe('credit and debit notes', () => {
    it('links a note to its original, requires a reason, and keeps the original\'s type', async () => {
      const orig = await issueNow(A.owner, standardBody([line({ unitPrice: 100 })])); // 115.00
      const noReason = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', lines: [line({ unitPrice: 10 })] });
      assert.equal(noReason.status, 400);
      assert.ok(noReason.body.fields.reasonCode);
      const ok = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 40 })], invoiceType: 'simplified' });
      assert.equal(ok.status, 201, JSON.stringify(ok.body));
      const n = ok.body.invoice;
      assert.equal(n.docType, 'credit_note');
      assert.equal(n.invoiceType, 'standard', 'same type as the original, whatever the request says');
      assert.equal(n.originalNumber, orig.number);
      assert.equal(String(n.originalInvoiceId), String(orig.id));
      assert.equal(n.reasonCode, '4');
      assert.equal(n.reason, 'In case of goods or services refund | عند ترجيع السلع أو الخدمات');
      assert.equal(n.buyer.vatNumber, '300000000000003');
      const detail = (await call('GET', `/api/invoices/${orig.id}`, A.owner)).body.invoice;
      assert.equal(detail.relatedNotes.length, 1);
      assert.equal(detail.creditedTotal, 46);
      assert.equal(detail.remainingToCredit, 69);
    });


    it('accepts only ZATCA’s 5 reasons, keeps the optional details, and refuses anything else', async () => {
      const orig = await issueNow(A.owner, standardBody([line({ unitPrice: 100 })]));
      const note = (body) => call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', lines: [line({ unitPrice: 1 })], ...body });
      for (const bad of [{}, { reasonCode: '' }, { reasonCode: '6' }, { reasonCode: '0' }, { reasonCode: 'Returned' }, { reasonCode: 4 }, { reason: 'Returned goods' }]) {
        const r = await note(bad);
        assert.equal(r.status, 400, JSON.stringify(bad));
        assert.ok(r.body.fields.reasonCode);
      }
      assert.equal((await note({ reasonCode: '2', reasonDetails: 'x'.repeat(301) })).status, 400);
      const ok = await note({ reasonCode: '5', reasonDetails: 'Buyer changed address' });
      assert.equal(ok.status, 201, JSON.stringify(ok.body));
      assert.equal(ok.body.invoice.reasonDetails, 'Buyer changed address');
      assert.match(ok.body.invoice.reason, /^In case of change in Seller’s or Buyer’s information \| عند التعديل على بيانات المورد أو المشتري \| Buyer changed address$/);
    });

    it('the internal note: owner and accountant write it, viewer reads it, cashier never sees it, and it is not in the PDF or the share link', async () => {
      const orig = await issueNow(A.owner, standardBody([line({ unitPrice: 100 })]));
      const SECRET = 'Customer called on 28 Dec, approved by Ahmed';
      const made = await call('POST', `/api/invoices/${orig.id}/notes`, A.accountant, { docType: 'credit_note', reasonCode: '1', internalNote: SECRET, lines: [line({ unitPrice: 5 })] });
      assert.equal(made.status, 201, JSON.stringify(made.body));
      const id = made.body.invoice.id;
      assert.equal(made.body.invoice.internalNote.text, SECRET);
      assert.equal(made.body.invoice.internalNote.authorEmail, 'accountant-a@example.com');
      assert.ok(made.body.invoice.internalNote.at);
      for (const who of [A.owner, A.accountant, A.viewer]) {
        const d = (await call('GET', `/api/invoices/${id}`, who)).body.invoice;
        assert.equal(d.internalNote?.text, SECRET);
      }
      const cashierView = await call('GET', `/api/invoices/${id}`, A.cashier);
      assert.ok(!JSON.stringify(cashierView.body || '').includes(SECRET));
      // not in lists, exports, the PDF or the share page
      assert.ok(!JSON.stringify((await call('GET', '/api/invoices', A.owner)).body).includes(SECRET));
      const pdf = await call('GET', `/api/invoices/${id}/pdf`, A.owner);
      assert.ok(!pdf.body.toString('latin1').includes('Ahmed'));
      const share = await call('POST', `/api/invoices/${id}/share`, A.owner);
      const token = share.body.shareUrl.split('/').slice(-2)[0];
      const pub = await call('GET', `/api/public/invoices/${token}/pdf`, null);
      assert.equal(pub.status, 200);
      assert.ok(!pub.body.toString('latin1').includes('Ahmed'));
      assert.ok(!JSON.stringify(share.body).includes(SECRET));
      // locked after issuing: no way to change or remove it
      for (const method of ['PUT', 'PATCH']) {
        const r = await call(method, `/api/invoices/${id}`, A.owner, { internalNote: 'changed' });
        assert.ok([400, 403, 405, 409].includes(r.status));
      }
      assert.equal((await call('DELETE', `/api/invoices/${id}`, A.owner)).status >= 400, true);
      assert.equal((await M.Invoice.findById(id)).internalNote.text, SECRET);
      await assert.rejects(async () => { const d = await M.Invoice.findById(id); d.internalNote = { text: 'x' }; await d.save(); }, /cannot be changed/);
    });

    it('a debit note against a simplified invoice is itself simplified', async () => {
      const orig = await issueNow(A.owner, simplified());
      const r = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'debit_note', reasonCode: '4', lines: [line({ unitPrice: 20 })] });
      assert.equal(r.status, 201);
      assert.equal(r.body.invoice.invoiceType, 'simplified');
      assert.equal(r.body.invoice.docType, 'debit_note');
    });

    it('refuses a credit note above the remaining balance, and accepts one for exactly what is left', async () => {
      const orig = await issueNow(A.owner, simplified([line({ unitPrice: 100 })])); // 115.00
      const first = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 60 })] }); // 69.00
      assert.equal(first.status, 201);
      const over = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 41 })] }); // 47.15 > 46.00
      assert.equal(over.status, 409);
      assert.equal(over.body.code, 'OVER_BALANCE');
      assert.equal(over.body.remaining, 46);
      const exact = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 40 })] }); // 46.00
      assert.equal(exact.status, 201, JSON.stringify(exact.body));
      const nothingLeft = await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 0.01 })] });
      assert.equal(nothingLeft.status, 409);
      // a refused attempt takes no number
      const all = await M.Invoice.find({ companyId: A.owner.companyId, sequence: { $type: 'number' } }).sort({ sequence: 1 }).select('sequence');
      all.forEach((doc, i) => assert.equal(doc.sequence, i + 1));
    });

    it('two credit notes at the same moment can never add up to more than the invoice', async () => {
      const orig = await issueNow(A.owner, simplified([line({ unitPrice: 100 })])); // 115.00
      const results = await Promise.all([1, 2, 3, 4].map(() => call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 50 })] }))); // 57.50 each
      assert.equal(results.filter((r) => r.status === 201).length, 2);
      assert.equal(results.filter((r) => r.status === 409).length, 2);
      const fresh = (await call('GET', `/api/invoices/${orig.id}`, A.owner)).body.invoice;
      assert.equal(fresh.creditedTotal, 115);
      assert.equal(fresh.remainingToCredit, 0);
    });

    it('only an issued invoice can have a note; notes can\'t have notes', async () => {
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      assert.equal((await call('POST', `/api/invoices/${draft.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line()] })).status, 409);
      const orig = await issueNow(A.owner, simplified());
      const note = (await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'debit_note', reasonCode: '4', lines: [line()] })).body.invoice;
      assert.equal((await call('POST', `/api/invoices/${note.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line()] })).status, 409);
    });

    it('notes are locked, numbered, and have a QR code like invoices', async () => {
      const orig = await issueNow(A.owner, simplified());
      const note = (await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 10 })] })).body.invoice;
      assert.ok(note.qr && note.uuid && note.number);
      assert.equal((await call('PUT', `/api/invoices/${note.id}`, A.owner, simplified())).status, 409);
      assert.equal((await call('DELETE', `/api/invoices/${note.id}`, A.owner)).status, 409);
    });

    it('cashiers and viewers can\'t issue notes, accountants can', async () => {
      const orig = await issueNow(A.cashier, simplified());
      const body = { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 5 })] };
      assert.equal((await call('POST', `/api/invoices/${orig.id}/notes`, A.cashier, body)).status, 403);
      assert.equal((await call('POST', `/api/invoices/${orig.id}/notes`, A.viewer, body)).status, 403);
      assert.equal((await call('POST', `/api/invoices/${orig.id}/notes`, A.accountant, body)).status, 201);
    });
  });

  // ------------------------------------------------------------ QR
  describe('Phase 1 QR code', () => {
    it('holds the seller name, VAT number, timestamp, total and VAT in ZATCA\'s tag-length-value format', async () => {
      const inv = await issueNow(A.owner, simplified([line({ unitPrice: 100 }), line({ unitPrice: 50.5, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-33' })]));
      const buf = Buffer.from(inv.qr, 'base64');
      // read the bytes by hand, independently of the app's own decoder
      const tags = {};
      let i = 0;
      while (i < buf.length) {
        const tag = buf[i];
        const len = buf[i + 1];
        tags[tag] = buf.subarray(i + 2, i + 2 + len).toString('utf8');
        i += 2 + len;
      }
      assert.deepEqual(Object.keys(tags).map(Number), [1, 2, 3, 4, 5]);
      assert.equal(tags[1], 'المنار للتجارة');
      assert.equal(tags[2], '300000000000003');
      assert.match(tags[3], /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
      assert.equal(tags[3], new Date(inv.issuedAt).toISOString().replace(/\.\d{3}Z$/, 'Z'));
      assert.equal(tags[4], '165.50');
      assert.equal(tags[5], '15.00');
      assert.deepEqual(decodeQr(inv.qr), tags);
      assert.equal(i, buf.length, 'nothing left over');
    });

    it('serves the QR as a PNG picture to people who can see the invoice', async () => {
      const inv = await issueNow(A.owner, simplified());
      const r = await call('GET', `/api/invoices/${inv.id}/qr.png`, A.owner);
      assert.equal(r.status, 200);
      assert.equal(r.type, 'image/png');
      assert.equal(r.body.subarray(1, 4).toString(), 'PNG');
      assert.equal((await call('GET', `/api/invoices/${inv.id}/qr.png`, B.owner)).status, 404);
    });
  });

  // ------------------------------------------------------------ PDF
  describe('PDF', () => {
    it('renders a PDF for an invoice, a simplified invoice, a credit note and a debit note', async () => {
      const std = await issueNow(A.owner, standardBody([line(), line({ nameEn: 'Export', vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' })]));
      const sim = await issueNow(A.owner, simplified());
      const cn = (await call('POST', `/api/invoices/${std.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 10 })] })).body.invoice;
      const dn = (await call('POST', `/api/invoices/${sim.id}/notes`, A.owner, { docType: 'debit_note', reasonCode: '4', lines: [line({ unitPrice: 10 })] })).body.invoice;
      for (const d of [std, sim, cn, dn]) {
        const r = await call('GET', `/api/invoices/${d.id}/pdf`, A.owner);
        assert.equal(r.status, 200);
        assert.equal(r.type, 'application/pdf');
        assert.equal(r.body.subarray(0, 5).toString(), '%PDF-');
        assert.ok(r.body.length > 5000);
      }
    });

    it('is only for issued documents, and a cashier can fetch only their own', async () => {
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      assert.equal((await call('GET', `/api/invoices/${draft.id}/pdf`, A.owner)).status, 409);
      const mine = await issueNow(A.cashier, simplified());
      assert.equal((await call('GET', `/api/invoices/${mine.id}/pdf`, A.cashier)).status, 200);
      assert.equal((await call('GET', `/api/invoices/${mine.id}/pdf`, A.cashier2)).status, 403);
      assert.equal((await call('GET', `/api/invoices/${mine.id}/pdf`, A.viewer)).status, 200);
    });
  });

  // ------------------------------------------------------------ logo
  describe('company logo', () => {
    const put = (who, body, type) => call('PUT', '/api/company/logo', who, body, { raw: true, headers: { 'Content-Type': type } });

    it('takes a PNG or JPG under 2 MB and shows it back', async () => {
      const r = await put(A.owner, PNG_1X1, 'image/png');
      assert.equal(r.status, 200, JSON.stringify(r.body));
      assert.equal(r.body.hasLogo, true);
      const got = await call('GET', '/api/company/logo', A.cashier);
      assert.equal(got.status, 200);
      assert.equal(got.type, 'image/png');
      assert.deepEqual(got.body, PNG_1X1);
      assert.equal((await call('GET', '/api/company', A.owner)).body.company.hasLogo, true);
      const inv = await issueNow(A.owner, simplified());
      const pdf = await call('GET', `/api/invoices/${inv.id}/pdf`, A.owner);
      assert.equal(pdf.status, 200);
    });

    it('refuses anything else: other types, files bigger than 2 MB, and files that only claim to be images', async () => {
      assert.equal((await put(A.owner, Buffer.from('GIF89a....'), 'image/gif')).status, 400);
      assert.equal((await put(A.owner, Buffer.from('hello'), 'text/plain')).status, 400);
      assert.equal((await put(A.owner, Buffer.from('<svg></svg>'), 'image/png')).status, 400, 'bytes decide, not the label');
      assert.equal((await put(A.owner, Buffer.alloc(0), 'image/png')).status, 400);
      const big = Buffer.concat([PNG_1X1, Buffer.alloc(2 * 1024 * 1024)]);
      assert.equal((await put(A.owner, big, 'image/png')).status, 413);
      assert.equal((await call('GET', '/api/company/logo', A.owner)).status, 200, 'the earlier logo is still there');
    });

    it('is the owner\'s to change, and one company can\'t see another\'s', async () => {
      assert.equal((await put(A.accountant, PNG_1X1, 'image/png')).status, 403);
      assert.equal((await put(A.cashier, PNG_1X1, 'image/png')).status, 403);
      assert.equal((await call('GET', '/api/company/logo', B.owner)).status, 404);
      assert.equal((await call('DELETE', '/api/company/logo', A.owner)).status, 200);
      assert.equal((await call('GET', '/api/company/logo', A.owner)).status, 404);
    });
  });

  // ------------------------------------------------------------ sharing
  describe('sharing', () => {
    it('a share link opens exactly that PDF without signing in, and is hard to guess', async () => {
      const a = await issueNow(A.owner, simplified());
      const b = await issueNow(A.owner, simplified([line({ unitPrice: 77 })]));
      const sa = (await call('POST', `/api/invoices/${a.id}/share`, A.owner)).body.shareUrl;
      const sb = (await call('POST', `/api/invoices/${b.id}/share`, A.owner)).body.shareUrl;
      assert.notEqual(sa, sb);
      assert.equal((await call('POST', `/api/invoices/${a.id}/share`, A.owner)).body.shareUrl, sa, 'same link each time');
      const token = sa.split('/').slice(-2)[0];
      assert.ok(token.length >= 43);
      const path = new URL(sa).pathname;
      const r = await call('GET', path, null);
      assert.equal(r.status, 200);
      assert.equal(r.type, 'application/pdf');
      assert.equal(r.body.subarray(0, 5).toString(), '%PDF-');
      assert.match(r.headers.get('content-disposition'), new RegExp(a.number));
      assert.equal((await call('GET', `/api/public/invoices/${token.slice(0, -1)}x/pdf`, null)).status, 404);
      assert.equal((await call('GET', '/api/public/invoices/short/pdf', null)).status, 404);
      assert.equal((await call('GET', `/api/public/invoices/${a.id}/pdf`, null)).status, 404, 'an invoice id is not a share token');
    });

    it('can\'t share a draft; a viewer can\'t create links; another company can\'t reach your link-making', async () => {
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      assert.equal((await call('POST', `/api/invoices/${draft.id}/share`, A.owner)).status, 409);
      const inv = await issueNow(A.owner, simplified());
      assert.equal((await call('POST', `/api/invoices/${inv.id}/share`, A.viewer)).status, 403);
      assert.equal((await call('POST', `/api/invoices/${inv.id}/share`, B.owner)).status, 404);
      assert.equal((await call('POST', `/api/invoices/${inv.id}/email`, B.owner, { to: 'x@example.com' })).status, 404);
    });

    it('emails the PDF to the buyer, to the address on the invoice or one typed in', async () => {
      const inv = await issueNow(A.owner, { invoiceType: 'standard', customerId: custA._id || custA.id, lines: [line()] });
      const sent = [];
      const log = console.log;
      console.log = (...a) => { sent.push(a.join(' ')); };
      try {
        const r = await call('POST', `/api/invoices/${inv.id}/email`, A.owner, { message: 'Thank you' });
        assert.equal(r.status, 200, JSON.stringify(r.body));
        assert.equal(r.body.to, 'buyer@example.com');
        const r2 = await call('POST', `/api/invoices/${inv.id}/email`, A.owner, { to: 'other@example.com' });
        assert.equal(r2.body.to, 'other@example.com');
      } finally {
        console.log = log;
      }
      const text = sent.join('\n');
      assert.match(text, /To: buyer@example.com/);
      assert.match(text, new RegExp(`Attachment: ${inv.number}.pdf`));
      assert.match(text, /\/api\/public\/invoices\//);
      assert.equal((await call('POST', `/api/invoices/${inv.id}/email`, A.owner, { to: 'not-an-email' })).status, 400);
    });
  });

  // ------------------------------------------------------------ list, filters, export
  describe('invoice list', () => {
    it('searches by number or customer, and filters by type, status, date range and amount', async () => {
      const list = async (qs, who = A.owner) => (await call('GET', `/api/invoices?limit=200&${qs}`, who)).body;
      const target = await issueNow(A.owner, { invoiceType: 'standard', customerId: custA._id || custA.id, lines: [line({ unitPrice: 4321 })] });
      assert.ok((await list(`q=${target.number}`)).invoices.some((i) => i.id === target.id));
      assert.ok((await list('q=al%20noor')).invoices.every((i) => /noor/i.test(i.customerNameEn)));
      assert.ok((await list('q=النور')).invoices.length >= 1, 'Arabic name search');
      assert.ok((await list('q=300000000000003')).invoices.length >= 1, 'VAT number search');
      assert.ok((await list('type=standard')).invoices.every((i) => i.invoiceType === 'standard'));
      assert.ok((await list('type=simplified')).invoices.every((i) => i.invoiceType === 'simplified'));
      assert.ok((await list('status=draft')).invoices.every((i) => i.status === 'draft'));
      const issued = await list('status=issued');
      assert.ok(issued.invoices.every((i) => i.status === 'issued'));
      assert.ok((await list('docType=credit_note')).invoices.every((i) => i.docType === 'credit_note'));
      const big = await list('minAmount=4900');
      assert.ok(big.invoices.length >= 1 && big.invoices.every((i) => i.grandTotal >= 4900));
      assert.ok((await list('maxAmount=100')).invoices.every((i) => i.grandTotal <= 100));
      const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
      assert.ok((await list(`from=${today}&to=${today}`)).total >= issued.total);
      assert.equal((await list('from=2001-01-01&to=2001-12-31')).total, 0);
      assert.equal((await list('q=zzzz-nothing')).total, 0);
      // paging
      const p1 = (await call('GET', '/api/invoices?limit=5&page=1', A.owner)).body;
      const p2 = (await call('GET', '/api/invoices?limit=5&page=2', A.owner)).body;
      assert.equal(p1.invoices.length, 5);
      assert.ok(!p1.invoices.some((i) => p2.invoices.some((j) => j.id === i.id)));
      // odd input never reaches the database as an operator
      assert.equal((await call('GET', '/api/invoices?q[$ne]=x&status[$ne]=draft', A.owner)).status, 200);
    });

    it('a cashier sees only their own; accountants and viewers see all; company B sees none of A\'s', async () => {
      const mine = await issueNow(A.cashier2, simplified());
      const cashier = (await call('GET', '/api/invoices?limit=200', A.cashier2)).body;
      assert.ok(cashier.invoices.every((i) => String(i.createdBy) === String(A.cashier2._id)));
      assert.ok(cashier.invoices.some((i) => i.id === mine.id));
      assert.equal((await call('GET', `/api/invoices/${mine.id}`, A.cashier)).status, 403);
      const total = (await call('GET', '/api/invoices?limit=1', A.owner)).body.total;
      assert.equal((await call('GET', '/api/invoices?limit=1', A.viewer)).body.total, total);
      assert.equal((await call('GET', '/api/invoices?limit=1', A.accountant)).body.total, total);
      const b = (await call('GET', '/api/invoices?limit=200', B.owner)).body;
      assert.ok(b.invoices.every((i) => i.id !== mine.id));
      assert.equal((await call('GET', `/api/invoices/${mine.id}`, B.owner)).status, 404);
    });

    it('lists and exports 10,000 invoices fast, and the Excel file matches the filtered list', async () => {
      // a third company with 10,000 issued invoices written straight into the database
      const res = await call('POST', '/api/auth/signup', null, { email: 'owner-c@example.com', mobile: '0500000009', password: 'password123' });
      assert.equal(res.status, 201);
      const C = { owner: await M.User.findOne({ email: 'owner-c@example.com' }) };
      C.owner.token = tokenFor(C.owner);
      const companyId = C.owner.companyId;
      const docs = [];
      const base = Date.now() - 200 * 86400e3;
      for (let i = 1; i <= 10000; i += 1) {
        const at = new Date(base + i * 1.7e6);
        const sub = 10 + (i % 500);
        docs.push({
          companyId, createdBy: C.owner._id, status: 'issued', docType: 'invoice', invoiceType: i % 3 ? 'simplified' : 'standard',
          sequence: i, number: `INV-${String(i).padStart(6, '0')}`, uuid: `u-${i}`, issuedAt: at, docDate: at,
          buyer: { nameEn: i % 7 === 0 ? 'Acme Customer' : `Customer ${i % 90}`, vatNumber: '' },
          lines: [{ nameEn: 'x', quantity: 1, unitPrice: sub, vatCategory: 'standard' }],
          totals: { subtotal: sub, totalVat: sub * 0.15, grandTotal: sub * 1.15 },
        });
      }
      await M.Invoice.collection.insertMany(docs);

      const t0 = Date.now();
      const filtered = await call('GET', '/api/invoices?type=standard&q=acme&minAmount=100&maxAmount=400&limit=50', C.owner);
      const listMs = Date.now() - t0;
      assert.equal(filtered.status, 200);
      assert.ok(listMs < 2000, `list took ${listMs} ms`);
      const everything = await call('GET', '/api/invoices?limit=200&page=40', C.owner);
      assert.equal(everything.body.total, 10000);
      assert.equal(everything.body.invoices.length, 200);

      const t1 = Date.now();
      const x = await call('GET', '/api/invoices/export?type=standard&q=acme&minAmount=100&maxAmount=400', C.owner);
      const exportMs = Date.now() - t1;
      assert.equal(x.status, 200);
      assert.ok(exportMs < 5000, `export took ${exportMs} ms`);
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(x.body);
      const rows = wb.getWorksheet('Invoices').rowCount - 1;
      assert.equal(rows, filtered.body.total, 'the file has exactly the filtered rows');
      assert.ok(rows > 0);
      // and the whole list
      const all = await call('GET', '/api/invoices/export', C.owner);
      const wb2 = new ExcelJS.Workbook();
      await wb2.xlsx.load(all.body);
      assert.equal(wb2.getWorksheet('Invoices').rowCount - 1, 10000);
    });

    it('exports are for owners, accountants and viewers, not cashiers', async () => {
      assert.equal((await call('GET', '/api/invoices/export', A.cashier)).status, 403);
      assert.equal((await call('GET', '/api/invoices/export', A.viewer)).status, 200);
      assert.equal((await call('GET', '/api/invoices/export', A.accountant)).status, 200);
    });
  });

  // ------------------------------------------------------------ roles
  describe('roles', () => {
    it('a viewer sees everything and changes nothing', async () => {
      const inv = await issueNow(A.owner, simplified());
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      assert.equal((await call('GET', `/api/invoices/${inv.id}`, A.viewer)).status, 200);
      for (const [method, path, body] of [
        ['POST', '/api/invoices', simplified()],
        ['PUT', `/api/invoices/${draft.id}`, simplified()],
        ['DELETE', `/api/invoices/${draft.id}`],
        ['POST', `/api/invoices/${draft.id}/issue`],
        ['POST', `/api/invoices/${inv.id}/share`],
        ['POST', `/api/invoices/${inv.id}/email`, { to: 'a@example.com' }],
      ]) {
        assert.equal((await call(method, path, A.viewer, body)).status, 403, `${method} ${path}`);
      }
      assert.equal((await call('GET', '/api/invoices/' + draft.id, A.viewer)).body.invoice.status, 'draft');
    });

    it('a cashier can\'t touch a colleague\'s drafts or issued invoices', async () => {
      const draft = (await call('POST', '/api/invoices', A.cashier, simplified())).body.invoice;
      assert.equal((await call('PUT', `/api/invoices/${draft.id}`, A.cashier2, simplified())).status, 403);
      assert.equal((await call('DELETE', `/api/invoices/${draft.id}`, A.cashier2)).status, 403);
      assert.equal((await call('POST', `/api/invoices/${draft.id}/issue`, A.cashier2)).status, 403);
      assert.equal((await call('POST', `/api/invoices/${draft.id}/issue`, A.cashier)).status, 200);
    });

    it('nobody signed out gets in', async () => {
      assert.equal((await call('GET', '/api/invoices', null)).status, 401);
      assert.equal((await call('POST', '/api/invoices', null, simplified())).status, 401);
      assert.equal((await call('GET', '/api/reports/dashboard', null)).status, 401);
    });

    it('company B cannot touch company A\'s invoices by any request', async () => {
      const inv = await issueNow(A.owner, simplified());
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      for (const [method, path, body] of [
        ['GET', `/api/invoices/${inv.id}`],
        ['GET', `/api/invoices/${inv.id}/pdf`],
        ['GET', `/api/invoices/${inv.id}/qr.png`],
        ['PUT', `/api/invoices/${draft.id}`, simplified()],
        ['DELETE', `/api/invoices/${draft.id}`],
        ['POST', `/api/invoices/${draft.id}/issue`],
        ['POST', `/api/invoices/${inv.id}/notes`, { docType: 'credit_note', reasonCode: '4', lines: [line()] }],
      ]) {
        assert.equal((await call(method, path, B.owner, body)).status, 404, `${method} ${path}`);
      }
      assert.equal((await call('GET', `/api/invoices/${draft.id}`, A.owner)).body.invoice.status, 'draft', 'still a draft, untouched');
    });
  });

  // ------------------------------------------------------------ trial
  describe('after the free trial', () => {
    it('blocks issuing invoices and notes, but still lets people sign in, view and download', async () => {
      const orig = await issueNow(A.owner, simplified());
      const draft = (await call('POST', '/api/invoices', A.owner, simplified())).body.invoice;
      await M.Company.updateOne({ _id: A.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() - 1000) } });
      try {
        const r = await call('POST', `/api/invoices/${draft.id}/issue`, A.owner);
        assert.equal(r.status, 403);
        assert.equal(r.body.code, 'TRIAL_ENDED');
        assert.equal((await call('POST', '/api/invoices', A.cashier, { ...simplified(), issue: true })).status, 403);
        assert.equal((await call('POST', `/api/invoices/${orig.id}/notes`, A.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 1 })] })).status, 403);
        // viewing and downloading still work
        assert.equal((await call('GET', '/api/invoices', A.owner)).status, 200);
        assert.equal((await call('GET', `/api/invoices/${orig.id}`, A.owner)).status, 200);
        assert.equal((await call('GET', `/api/invoices/${orig.id}/pdf`, A.owner)).status, 200);
        assert.equal((await call('GET', '/api/invoices/export', A.owner)).status, 200);
        assert.equal((await call('GET', '/api/reports/dashboard', A.owner)).status, 200);
        assert.equal((await call('POST', '/api/auth/login', null, { email: 'owner-a@example.com', password: 'password123' })).status, 200);
        // no number was taken by the refused attempts
        const all = await M.Invoice.find({ companyId: A.owner.companyId, sequence: { $type: 'number' } }).sort({ sequence: 1 }).select('sequence');
        all.forEach((doc, i) => assert.equal(doc.sequence, i + 1));
      } finally {
        await M.Company.updateOne({ _id: A.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() + 5 * 86400e3) } });
      }
      assert.equal((await call('POST', `/api/invoices/${draft.id}/issue`, A.owner)).status, 200);
    });
  });
  // ------------------------------------------------------------ Saudi address rules
  describe('Saudi address rules', () => {
    const good = { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' };

    it('refuses a seller address with a 3-digit building number, a 4-digit postal code or a bad additional number, with a message per field', async () => {
      const cases = [
        [{ buildingNumber: '123' }, 'address.buildingNumber', /exactly 4 digits/],
        [{ buildingNumber: '12345' }, 'address.buildingNumber', /exactly 4 digits/],
        [{ postalCode: '1221' }, 'address.postalCode', /exactly 5 digits/],
        [{ postalCode: '12a11' }, 'address.postalCode', /exactly 5 digits/],
        [{ additionalNumber: '567' }, 'address.additionalNumber', /exactly 4 digits/],
      ];
      for (const [change, field, message] of cases) {
        const r = await call('PUT', '/api/company', A.owner, { address: { ...good, ...change } });
        assert.equal(r.status, 400, JSON.stringify(change));
        assert.match(r.body.fields[field], message);
      }
      assert.equal((await call('PUT', '/api/company', A.owner, { address: good })).status, 200);
    });

    it('refuses a customer with a 3-digit building number or a 4-digit postal code, and a business customer without a full address', async () => {
      const base = { type: 'business', nameEn: 'Addr Co', vatNumber: '300000000000003', ...good };
      for (const [change, field] of [[{ buildingNumber: '123' }, 'buildingNumber'], [{ postalCode: '1221' }, 'postalCode'], [{ additionalNumber: '12' }, 'additionalNumber'], [{ streetName: '' }, 'streetName'], [{ district: '' }, 'district'], [{ city: '' }, 'city']]) {
        const r = await call('POST', '/api/customers', A.owner, { ...base, ...change });
        assert.equal(r.status, 400, field);
        assert.ok(r.body.fields[field], field);
      }
      const individual = await call('POST', '/api/customers', A.owner, { type: 'individual', nameEn: 'Person', postalCode: '1' });
      assert.equal(individual.status, 400);
      assert.equal((await call('POST', '/api/customers', A.owner, base)).status, 201);
    });

    it('flags saved records that break the rules and blocks the next standard invoice to that customer, and the next invoice from that seller', async () => {
      // records saved before the rules existed (written straight to the database)
      const old = await M.Customer.create({ companyId: A.owner.companyId, type: 'business', nameEn: 'Old Co', vatNumber: '300000000000003', address: { ...good, buildingNumber: '123', postalCode: '1221' } });
      const list = (await call('GET', '/api/customers', A.owner)).body.customers;
      const flagged = list.find((c) => c.id === String(old._id));
      assert.ok(flagged.addressProblems.buildingNumber && flagged.addressProblems.postalCode);
      assert.deepEqual(list.find((c) => c.nameEn === 'Addr Co').addressProblems, {});
      const r = await call('POST', '/api/invoices', A.owner, { invoiceType: 'standard', customerId: String(old._id), lines: [line()], issue: true });
      assert.equal(r.status, 400);
      assert.match(r.body.fields.customerId, /saved details break the rules/);

      const company = await M.Company.findById(A.owner.companyId);
      const keep = company.address.toObject();
      await M.Company.updateOne({ _id: company._id }, { $set: { 'address.postalCode': '1221' } });
      assert.ok((await call('GET', '/api/company', A.owner)).body.company.addressProblems.postalCode);
      const blocked = await call('POST', '/api/invoices', A.owner, simplified());
      assert.equal(blocked.status, 409);
      assert.match(blocked.body.error, /address/i);
      await M.Company.updateOne({ _id: company._id }, { $set: { address: keep } });
      assert.equal((await call('POST', '/api/invoices', A.owner, { ...simplified(), issue: true })).status, 201);
    });
  });

});

// ---------------------------------------------------------------- dashboard and reports (their own company, fresh numbers)
describe('Dashboard and reports', { skip }, () => {
  let server, base, M, tokenFor;
  const D = {};
  const call = async (method, path, who, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get('content-type') || '';
    const out = type.includes('json') ? await res.json().catch(() => null) : Buffer.from(await res.arrayBuffer());
    return { status: res.status, body: out, type };
  };
  const line = (extra = {}) => ({ nameEn: 'Item', quantity: 1, unitPrice: 100, vatCategory: 'standard', ...extra });
  const riyadh = (d) => new Date(d.getTime() + 3 * 3600e3);

  before(async () => {
    const uri = BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_reports$2');
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    // a second connection is not possible on the default mongoose connection, so this suite waits for the first one to finish
    if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
    await mongoose.connect(uri);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('./app.js');
    const { User } = await import('./models/User.js');
    const { Company } = await import('./models/Company.js');
    const { Invoice } = await import('./models/Invoice.js');
    const { signAuthToken } = await import('./utils/tokens.js');
    M = { User, Company, Invoice };
    tokenFor = signAuthToken;
    await Invoice.init();
    server = createApp().listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
    assert.equal((await call('POST', '/api/auth/signup', null, { email: 'owner-d@example.com', mobile: '0500000001', password: 'password123' })).status, 201);
    D.owner = await User.findOne({ email: 'owner-d@example.com' });
    for (const role of ['viewer', 'cashier', 'accountant']) {
      D[role] = await User.create({ email: `${role}-d@example.com`, mobile: '0500000002', passwordHash: await User.hashPassword('password123'), companyId: D.owner.companyId, role, status: 'active' });
    }
    for (const who of [D.owner, D.viewer, D.cashier, D.accountant]) who.token = tokenFor(who);
    await call('PUT', '/api/company', D.owner, {
      legalNameEn: 'Report Co', legalNameAr: 'شركة التقارير', vatNumber: '300000000000003', crNumber: '1010000000',
      address: { buildingNumber: '1111', streetName: 'Main', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' },
    });
  });

  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  // Moves an issued document into a past month (written straight to the database: there is no screen that back-dates)
  const backdate = (id, date) => M.Invoice.collection.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { issuedAt: date, docDate: date } });

  it('totals the dashboard from the issued invoices, subtracts credit notes, shows empty months as zero, and compares with last month', async () => {
    const mk = async (who, body) => (await call('POST', '/api/invoices', who, { ...body, issue: true })).body.invoice;
    const now = new Date();
    const lastMonth = new Date(Date.UTC(riyadh(now).getUTCFullYear(), riyadh(now).getUTCMonth() - 1, 15, 9));

    // this month: 200 + 100 (+VAT), a credit note of 50 (+VAT); a draft that must not count
    const a = await mk(D.owner, { invoiceType: 'simplified', lines: [line({ unitPrice: 200 })] }); // 230
    await mk(D.cashier, { invoiceType: 'simplified', lines: [line({ unitPrice: 100 })] }); // 115
    const cn = await call('POST', `/api/invoices/${a.id}/notes`, D.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 50 })] }); // -57.50
    assert.equal(cn.status, 201);
    await call('POST', '/api/invoices', D.owner, { invoiceType: 'simplified', lines: [line({ unitPrice: 9999 })] });
    // last month: one invoice of 1000 (+VAT) = 1150
    const old = await mk(D.owner, { invoiceType: 'simplified', lines: [line({ unitPrice: 1000 })] });
    await backdate(old.id, lastMonth);
    // 3 months ago: 40 (+VAT) = 46
    const older = await mk(D.owner, { invoiceType: 'simplified', lines: [line({ unitPrice: 40 })] });
    await backdate(older.id, new Date(Date.UTC(riyadh(now).getUTCFullYear(), riyadh(now).getUTCMonth() - 3, 10, 9)));

    const r = await call('GET', '/api/reports/dashboard', D.owner);
    assert.equal(r.status, 200);
    const d = r.body;
    assert.equal(d.current.sales, 287.5, 'sales including VAT, credit note subtracted');
    assert.equal(d.current.vat, 37.5);
    assert.equal(d.current.invoices, 2);
    assert.equal(d.previous.sales, 1150);
    assert.equal(d.previous.vat, 150);
    assert.equal(d.previous.invoices, 1);
    assert.equal(d.changes.sales, -75);
    assert.equal(d.series.length, 6);
    assert.equal(d.series[5].sales, 287.5);
    assert.equal(d.series[4].sales, 1150);
    assert.equal(d.series[3].sales, 0, 'a month with nothing issued is zero');
    assert.equal(d.series[2].sales, 46);
    assert.equal(d.series[2].vat, 6);
    assert.equal(d.series[1].sales, 0);
    assert.equal(d.series[0].sales, 0);
    assert.ok(d.recent.length >= 3 && d.recent.every((x) => x.status === 'issued'));
    const sum = d.series.reduce((s, x) => s + x.sales, 0);
    assert.equal(Math.round(sum * 100) / 100, 287.5 + 1150 + 46);

    // a cashier's dashboard counts only their own invoice
    const c = (await call('GET', '/api/reports/dashboard', D.cashier)).body;
    assert.equal(c.current.sales, 115);
    assert.equal(c.current.invoices, 1);
    // another month can be asked for
    const m = `${riyadh(lastMonth).getUTCFullYear()}-${String(riyadh(lastMonth).getUTCMonth() + 1).padStart(2, '0')}`;
    assert.equal((await call('GET', `/api/reports/dashboard?month=${m}`, D.owner)).body.current.sales, 1150);
  });

  it('counts customers once per month: active customers this month against last month', async () => {
    const cust = (await call('POST', '/api/customers', D.owner, {
      type: 'business', nameEn: 'Repeat Buyer', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
      buildingNumber: '1234', streetName: 'S', district: 'D', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678',
    })).body.customer;
    const id = cust._id || cust.id;
    for (let i = 0; i < 3; i += 1) await call('POST', '/api/invoices', D.owner, { invoiceType: 'standard', customerId: id, lines: [line()], issue: true });
    const d = (await call('GET', '/api/reports/dashboard', D.owner)).body;
    assert.equal(d.current.customers, 1, 'three invoices to the same customer count as one');
    assert.equal(d.previous.customers, 0);
    // the customer's history shows their real documents
    const h = await call('GET', `/api/customers/${id}/invoices`, D.owner);
    assert.equal(h.status, 200);
    assert.equal(h.body.invoices.length, 3);
    assert.equal((await call('GET', `/api/customers/${id}/invoices`, D.cashier)).status, 403);
    assert.equal((await call('GET', `/api/customers/${id}/invoices`, D.viewer)).status, 200);
  });

  it('builds the VAT summary by category, adjusted for credit and debit notes', async () => {
    // a fresh month window: use a fixed past range so earlier tests don't interfere
    const mk = async (body, when) => {
      const inv = (await call('POST', '/api/invoices', D.owner, { ...body, issue: true })).body.invoice;
      await backdate(inv.id, when);
      return inv;
    };
    const day = (d) => new Date(`2025-03-${d}T10:00:00Z`);
    const std = await mk({ invoiceType: 'simplified', lines: [line({ unitPrice: 100 }), line({ unitPrice: 50, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' }), line({ unitPrice: 30, vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-29' })] }, day('05'));
    const cnRes = await call('POST', `/api/invoices/${std.id}/notes`, D.owner, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 20 }), line({ unitPrice: 10, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' })] });
    await backdate(cnRes.body.invoice.id, day('06'));
    const dnRes = await call('POST', `/api/invoices/${std.id}/notes`, D.owner, { docType: 'debit_note', reasonCode: '4', lines: [line({ unitPrice: 5 })] });
    await backdate(dnRes.body.invoice.id, day('07'));
    await mk({ invoiceType: 'simplified', lines: [line({ unitPrice: 999 })] }, new Date('2025-04-02T10:00:00Z')); // outside the range

    const r = await call('GET', '/api/reports/vat-summary?from=2025-03-01&to=2025-03-31', D.owner);
    assert.equal(r.status, 200);
    const row = (c) => r.body.rows.find((x) => x.category === c);
    assert.deepEqual(row('standard').invoices, { taxable: 100, vat: 15 });
    assert.deepEqual(row('standard').creditNotes, { taxable: 20, vat: 3 });
    assert.deepEqual(row('standard').debitNotes, { taxable: 5, vat: 0.75 });
    assert.deepEqual(row('standard').net, { taxable: 85, vat: 12.75 });
    assert.deepEqual(row('zero_rated').net, { taxable: 40, vat: 0 });
    assert.deepEqual(row('exempt').net, { taxable: 30, vat: 0 });
    assert.deepEqual(r.body.total, { taxable: 155, vat: 12.75, grand: 167.75 });
    // the last day of the range counts, the next day does not
    assert.equal((await call('GET', '/api/reports/vat-summary?from=2025-04-02&to=2025-04-02', D.owner)).body.total.taxable, 999);
    assert.equal((await call('GET', '/api/reports/vat-summary?from=2025-04-03&to=2025-04-30', D.owner)).body.total.taxable, 0);
    assert.equal((await call('GET', '/api/reports/vat-summary?from=2025-05-01&to=2025-04-01', D.owner)).status, 400);

    const xlsx = await call('GET', '/api/reports/vat-summary/export?from=2025-03-01&to=2025-03-31&format=xlsx', D.owner);
    assert.equal(xlsx.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(xlsx.body);
    const ws = wb.getWorksheet('VAT summary');
    const values = [];
    ws.eachRow((rw) => values.push(rw.values.slice(1)));
    const standard = values.find((v) => v[0] === 'Standard rate');
    assert.equal(standard[7], 85);
    assert.equal(standard[8], 12.75);
    const pdf = await call('GET', '/api/reports/vat-summary/export?from=2025-03-01&to=2025-03-31&format=pdf', D.owner);
    assert.equal(pdf.status, 200);
    assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
  });

  it('builds the invoice register with sales by customer and by item, and exports it', async () => {
    const r = await call('GET', '/api/reports/register?from=2025-03-01&to=2025-03-31', D.owner);
    assert.equal(r.status, 200);
    assert.equal(r.body.total, 3);
    assert.deepEqual(r.body.rows.map((x) => x.docType).sort(), ['credit_note', 'debit_note', 'invoice']);
    const itemTotal = r.body.salesByItem.reduce((s, i) => s + i.total, 0);
    const custTotal = r.body.salesByCustomer.reduce((s, c) => s + c.total, 0);
    assert.equal(Math.round(itemTotal * 100) / 100, 167.75);
    assert.equal(Math.round(custTotal * 100) / 100, 167.75, 'both views add up to the same net sales');
    const x = await call('GET', '/api/reports/register/export?from=2025-03-01&to=2025-03-31', D.owner);
    assert.equal(x.status, 200);
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(x.body);
    assert.deepEqual(wb.worksheets.map((w) => w.name), ['Invoice register', 'Sales by customer', 'Sales by item']);
    const reg = wb.getWorksheet('Invoice register');
    const credit = [];
    reg.eachRow((rw) => { if (rw.getCell(1).value?.toString().startsWith('CN-')) credit.push(rw.getCell(9).value); });
    assert.deepEqual(credit, [-33], 'credit notes are negative in the register (20 + 3 VAT + 10 zero-rated)');
  });

  it('reports are for owners, accountants and viewers; cashiers are refused', async () => {
    for (const path of ['/api/reports/vat-summary', '/api/reports/register', '/api/reports/vat-summary/export', '/api/reports/register/export']) {
      assert.equal((await call('GET', path, D.cashier)).status, 403, path);
      assert.equal((await call('GET', path, D.viewer)).status, 200, path);
      assert.equal((await call('GET', path, D.accountant)).status, 200, path);
    }
  });

});
