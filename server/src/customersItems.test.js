// Integration tests for Customers, Items & VAT. They need a real MongoDB; point TEST_MONGO_URI at a database
// whose name contains "test" (it is emptied afterwards), e.g.
//   TEST_MONGO_URI=mongodb://127.0.0.1:27017/zatca_test npm test
// Without it these tests are skipped.
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const URI = process.env.TEST_MONGO_URI;
const skip = !URI;

describe('Customers, Items & VAT', { skip }, () => {
  let server, base, models, tokenFor;
  const A = {}; // company A: owner, accountant, viewer, cashier (+ their tokens)
  const B = {}; // company B: owner

  const call = async (method, path, who, body) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(who ? { Authorization: `Bearer ${who.token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    let json = null;
    try { json = await res.json(); } catch { /* no body */ }
    return { status: res.status, body: json };
  };

  const business = (extra = {}) => ({
    type: 'business', nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
    buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678',
    phone: '+966500000000', email: 'accounts@alnoor.example', ...extra,
  });
  const item = (extra = {}) => ({ nameEn: 'Consulting', nameAr: 'استشارات', code: 'CONS-1', unit: 'hour', unitPrice: 250, vatCategory: 'standard', ...extra });

  before(async () => {
    const dbName = new URL(URI).pathname.slice(1);
    assert.match(dbName, /test/i, 'TEST_MONGO_URI must point at a database with "test" in its name');
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CLIENT_URL ||= 'http://localhost:5173';
    delete process.env.TRIAL_PERIOD_DAYS; // test the built-in default
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();

    const { createApp } = await import('./app.js');
    const { User } = await import('./models/User.js');
    const { Company } = await import('./models/Company.js');
    const { Customer } = await import('./models/Customer.js');
    const { Item } = await import('./models/Item.js');
    const { Invoice } = await import('./models/Invoice.js');
    const { PlatformSetting } = await import('./models/PlatformSetting.js');
    const { signAuthToken } = await import('./utils/tokens.js');
    models = { User, Company, Customer, Item, Invoice, PlatformSetting };
    await Promise.all([Customer.init(), Item.init()]);

    server = createApp().listen(0);
    base = `http://127.0.0.1:${server.address().port}`;

    tokenFor = (user) => signAuthToken(user);
    // owners sign up through the real endpoint (this also checks the trial length)
    for (const [who, email] of [[A, 'owner-a@example.com'], [B, 'owner-b@example.com']]) {
      const res = await call('POST', '/api/auth/signup', null, { email, mobile: '0500000001', password: 'password123' });
      assert.equal(res.status, 201);
      who.owner = await User.findOne({ email });
      who.owner.token = tokenFor(who.owner);
      who.owner.company = await Company.findById(who.owner.companyId);
    }
    for (const role of ['accountant', 'viewer', 'cashier']) {
      const user = await User.create({
        email: `${role}-a@example.com`, mobile: '0500000002', passwordHash: await User.hashPassword('password123'),
        companyId: A.owner.companyId, role, status: 'active',
      });
      A[role] = user;
      A[role].token = tokenFor(user);
    }
    A.owner.token = tokenFor(A.owner);
  });

  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  // ---------------------------------------------------------------- trial
  it('gives new sign-ups a 10-day free trial', () => {
    const days = (A.owner.company.trialEndsAt.getTime() - A.owner.company.createdAt.getTime()) / 86400000;
    assert.ok(Math.abs(days - 10) < 0.01, `trial was ${days} days`);
  });

  // ---------------------------------------------------------------- VAT
  describe('VAT', () => {
    it('shows the standard rate (15%), the three categories and ZATCA reasons to every signed-in role, including cashiers', async () => {
      for (const who of [A.owner, A.accountant, A.viewer, A.cashier]) {
        const res = await call('GET', '/api/vat', who);
        assert.equal(res.status, 200);
        assert.equal(res.body.standardRate, 15);
        assert.deepEqual(res.body.categories, ['standard', 'zero_rated', 'exempt']);
        const codes = res.body.exemptionReasons.map((r) => r.code);
        for (const code of ['VATEX-SA-29', 'VATEX-SA-29-7', 'VATEX-SA-30', 'VATEX-SA-32', 'VATEX-SA-33', 'VATEX-SA-34-1', 'VATEX-SA-34-5', 'VATEX-SA-35', 'VATEX-SA-36', 'VATEX-SA-EDU', 'VATEX-SA-HEA', 'VATEX-SA-MLTRY']) {
          assert.ok(codes.includes(code), `${code} missing`);
        }
        assert.ok(res.body.exemptionReasons.every((r) => r.en && r.ar));
      }
      assert.equal((await call('GET', '/api/vat', null)).status, 401);
    });

    it('stores the rate once, as a platform setting, and lets nobody change it from the app', async () => {
      assert.equal(await models.PlatformSetting.countDocuments({ key: 'vat' }), 1);
      for (const method of ['PUT', 'PATCH', 'POST', 'DELETE']) {
        const res = await call(method, '/api/vat', A.owner, { standardRate: 5 });
        assert.ok([404, 405].includes(res.status), `${method} gave ${res.status}`);
      }
      assert.equal((await call('GET', '/api/vat', A.owner)).body.standardRate, 15);
    });

    it('takes the rate shown on items from the central setting', async () => {
      const created = await call('POST', '/api/items', A.owner, item({ code: 'RATE-1' }));
      assert.equal(created.body.item.vatRate, 15);
      await models.PlatformSetting.updateOne({ key: 'vat' }, { value: { standardRate: 16 } }); // an operator changes it centrally
      assert.equal((await call('GET', `/api/items/${created.body.item.id}`, A.owner)).body.item.vatRate, 16);
      assert.equal((await call('GET', '/api/vat', A.cashier)).body.standardRate, 16);
      await models.PlatformSetting.updateOne({ key: 'vat' }, { value: { standardRate: 15 } });
    });
  });

  // ---------------------------------------------------------------- customers
  describe('Customers', () => {
    it('refuses a business customer with a missing address and says which fields', async () => {
      const res = await call('POST', '/api/customers', A.owner, business({ streetName: '', city: '', postalCode: '' }));
      assert.equal(res.status, 400);
      assert.ok(res.body.fields.streetName && res.body.fields.city && res.body.fields.postalCode);
      assert.equal(res.body.fields.district, undefined);
      assert.equal(await models.Customer.countDocuments({ companyId: A.owner.companyId }), 0);
    });

    it('refuses a business customer without a name or VAT number', async () => {
      const res = await call('POST', '/api/customers', A.owner, business({ nameEn: '', nameAr: '', vatNumber: '' }));
      assert.equal(res.status, 400);
      assert.ok(res.body.fields.nameEn);
      assert.match(res.body.fields.vatNumber, /needs a VAT number/);
    });

    it('refuses an invalid VAT number (15 digits, starting and ending with 3), for businesses and individuals', async () => {
      for (const vat of ['30000000000003', '3000000000000030', '400000000000003', '300000000000004', '30000000000000a', ' ', 'x']) {
        const res = await call('POST', '/api/customers', A.owner, business({ vatNumber: vat }));
        assert.equal(res.status, 400, `VAT ${JSON.stringify(vat)} was accepted`);
        assert.ok(res.body.fields.vatNumber);
      }
      const individual = await call('POST', '/api/customers', A.owner, { type: 'individual', nameEn: 'Sara', vatNumber: '12345' });
      assert.equal(individual.status, 400);
      assert.ok(individual.body.fields.vatNumber);
    });

    it('refuses badly formed address numbers and email', async () => {
      const res = await call('POST', '/api/customers', A.owner, business({ buildingNumber: '12', postalCode: '1221', additionalNumber: 'abcd', email: 'nope' }));
      assert.equal(res.status, 400);
      assert.ok(res.body.fields.buildingNumber && res.body.fields.postalCode && res.body.fields.additionalNumber && res.body.fields.email);
    });

    it('accepts an individual with only a name, and a valid business', async () => {
      const individual = await call('POST', '/api/customers', A.owner, { type: 'individual', nameAr: 'سارة' });
      assert.equal(individual.status, 201);
      assert.equal(individual.body.customer.isActive, true);
      const biz = await call('POST', '/api/customers', A.owner, business());
      assert.equal(biz.status, 201);
      assert.equal(biz.body.customer.vatNumber, '300000000000003');
      assert.equal(biz.body.customer.city, 'Riyadh');
    });

    it('keeps records after the app restarts (they are in the database, not in memory)', async () => {
      const before = await call('GET', '/api/customers', A.owner);
      assert.equal(before.body.customers.length, 2);
      // a "restart": a brand-new app instance on the same database, with a freshly signed-in token
      const { createApp } = await import('./app.js');
      const second = createApp().listen(0);
      try {
        const res = await fetch(`http://127.0.0.1:${second.address().port}/api/customers`, { headers: { Authorization: `Bearer ${tokenFor(A.owner)}` } });
        assert.equal((await res.json()).customers.length, 2);
      } finally {
        second.close();
      }
    });

    it('searches by name (either language), VAT number and filters by type/status', async () => {
      const find = async (qs) => (await call('GET', `/api/customers?${qs}`, A.owner)).body.customers;
      assert.equal((await find('q=noor')).length, 1);
      assert.equal((await find(`q=${encodeURIComponent('النور')}`)).length, 1);
      assert.equal((await find('q=300000000000003')).length, 1);
      assert.equal((await find(`q=${encodeURIComponent('سارة')}`)).length, 1);
      assert.equal((await find('q=zzz-nothing')).length, 0);
      assert.equal((await find('type=individual')).length, 1);
      assert.equal((await find('q=a.b')).length, 0); // regex characters are plain text
    });

    it('edits a customer and keeps the data it was not asked to change out of the way', async () => {
      const list = (await call('GET', '/api/customers?q=noor', A.owner)).body.customers[0];
      const res = await call('PUT', `/api/customers/${list.id}`, A.owner, { ...business(), nameEn: 'Al Noor Trading Co', isActive: false, companyId: String(B.owner.companyId) });
      assert.equal(res.status, 200);
      assert.equal(res.body.customer.nameEn, 'Al Noor Trading Co');
      assert.equal(res.body.customer.isActive, true, 'isActive must not be changeable through an edit');
      const stored = await models.Customer.findById(list.id);
      assert.equal(String(stored.companyId), String(A.owner.companyId));
      const bad = await call('PUT', `/api/customers/${list.id}`, A.owner, business({ vatNumber: '123' }));
      assert.equal(bad.status, 400);
      assert.equal((await models.Customer.findById(list.id)).vatNumber, '300000000000003');
    });

    it('deactivates and reactivates: hidden from the invoice picker, still in the list', async () => {
      const { id } = (await call('GET', '/api/customers?type=business', A.owner)).body.customers[0];
      assert.equal((await call('GET', '/api/customers/pick', A.cashier)).body.customers.length, 2);

      const off = await call('POST', `/api/customers/${id}/deactivate`, A.owner);
      assert.equal(off.body.customer.isActive, false);
      const pick = (await call('GET', '/api/customers/pick', A.cashier)).body.customers;
      assert.equal(pick.length, 1);
      assert.ok(!pick.some((c) => c.id === id));
      const all = (await call('GET', '/api/customers', A.owner)).body.customers;
      assert.ok(all.some((c) => c.id === id && c.isActive === false));
      assert.equal((await call('GET', '/api/customers?status=inactive', A.owner)).body.customers.length, 1);

      assert.equal((await call('POST', `/api/customers/${id}/reactivate`, A.owner)).body.customer.isActive, true);
      assert.equal((await call('GET', '/api/customers/pick', A.cashier)).body.customers.length, 2);
    });

    it('deletes a customer never used on an invoice, but only deactivates one that was used', async () => {
      const unused = (await call('POST', '/api/customers', A.owner, { type: 'individual', nameEn: 'Temp' })).body.customer;
      assert.equal((await call('DELETE', `/api/customers/${unused.id}`, A.accountant)).status, 200);
      assert.equal((await call('GET', `/api/customers/${unused.id}`, A.owner)).status, 404);

      const used = (await call('POST', '/api/customers', A.owner, { type: 'individual', nameEn: 'Used one' })).body.customer;
      await models.Invoice.create({ companyId: A.owner.companyId, createdBy: A.owner._id, invoiceType: 'simplified', customerId: used.id });
      assert.equal((await call('GET', `/api/customers/${used.id}`, A.owner)).body.customer.inUse, true);
      assert.equal((await call('GET', '/api/customers', A.owner)).body.customers.find((c) => c.id === used.id).inUse, true);
      assert.equal((await call('GET', '/api/customers?q=noor', A.owner)).body.customers[0].inUse, false);
      const refused = await call('DELETE', `/api/customers/${used.id}`, A.owner);
      assert.equal(refused.status, 409);
      assert.match(refused.body.error, /only be deactivated/);
      assert.equal((await call('GET', `/api/customers/${used.id}`, A.owner)).status, 200);
      assert.equal((await call('POST', `/api/customers/${used.id}/deactivate`, A.owner)).status, 200);
    });
  });

  // ---------------------------------------------------------------- items
  describe('Items & services', () => {
    it('saves an item with the price in SAR excluding VAT and shows its VAT category', async () => {
      const res = await call('POST', '/api/items', A.owner, item({ unitPrice: '99.999' }));
      assert.equal(res.status, 201);
      assert.equal(res.body.item.unitPrice, 100);
      assert.equal(res.body.item.vatCategory, 'standard');
      assert.equal(res.body.item.exemptionReasonCode, '');
    });

    it('refuses a duplicate code within one company (any capitalisation) but accepts it in another company', async () => {
      const again = await call('POST', '/api/items', A.owner, item());
      assert.equal(again.status, 400);
      assert.ok(again.body.fields.code);
      assert.equal((await call('POST', '/api/items', A.accountant, item({ code: 'cons-1' }))).status, 400);

      const other = await call('POST', '/api/items', B.owner, item());
      assert.equal(other.status, 201, 'a different company may use the same code');
      assert.equal(await models.Item.countDocuments({ code: 'CONS-1' }), 2);
    });

    it('refuses a duplicate code when editing, but lets an item keep its own code', async () => {
      const a = (await call('POST', '/api/items', A.owner, item({ code: 'EDIT-A' }))).body.item;
      await call('POST', '/api/items', A.owner, item({ code: 'EDIT-B' }));
      assert.equal((await call('PUT', `/api/items/${a.id}`, A.owner, item({ code: 'EDIT-B' }))).status, 400);
      assert.equal((await call('PUT', `/api/items/${a.id}`, A.owner, item({ code: 'EDIT-A', unitPrice: 5 }))).status, 200);
    });

    it('refuses Zero-rated and Exempt items without a reason, and any reason that is not ZATCA\'s for that category', async () => {
      for (const vatCategory of ['zero_rated', 'exempt']) {
        const missing = await call('POST', '/api/items', A.owner, item({ code: `NR-${vatCategory}`, vatCategory }));
        assert.equal(missing.status, 400);
        assert.ok(missing.body.fields.exemptionReasonCode);
      }
      const madeUp = await call('POST', '/api/items', A.owner, item({ code: 'MU-1', vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-999' }));
      assert.equal(madeUp.status, 400);
      const freeText = await call('POST', '/api/items', A.owner, item({ code: 'MU-2', vatCategory: 'zero_rated', exemptionReasonCode: 'Because I said so' }));
      assert.equal(freeText.status, 400);
      const wrongCategory = await call('POST', '/api/items', A.owner, item({ code: 'MU-3', vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-32' }));
      assert.equal(wrongCategory.status, 400);
      assert.equal(await models.Item.countDocuments({ code: /^(NR|MU)-/ }), 0);
    });

    it('accepts Zero-rated and Exempt items with an official reason, at 0%', async () => {
      const zero = await call('POST', '/api/items', A.owner, item({ code: 'EXP-1', vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' }));
      assert.equal(zero.status, 201);
      assert.equal(zero.body.item.vatRate, 0);
      assert.equal(zero.body.item.exemptionReason.en, 'Export of goods');
      const exempt = await call('POST', '/api/items', A.owner, item({ code: 'FIN-1', vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-29' }));
      assert.equal(exempt.status, 201);
      assert.equal(exempt.body.item.vatRate, 0);
    });

    it('drops the reason when an item is switched back to Standard', async () => {
      const id = (await call('GET', '/api/items?q=EXP-1', A.owner)).body.items[0].id;
      const res = await call('PUT', `/api/items/${id}`, A.owner, item({ code: 'EXP-1', vatCategory: 'standard', exemptionReasonCode: 'VATEX-SA-32' }));
      assert.equal(res.status, 200);
      assert.equal(res.body.item.exemptionReasonCode, '');
    });

    it('refuses a negative or non-numeric price, an unknown VAT category and no name', async () => {
      const res = await call('POST', '/api/items', A.owner, { nameEn: '', code: 'BAD-1', unitPrice: -1, vatCategory: 'reduced' });
      assert.equal(res.status, 400);
      assert.ok(res.body.fields.nameEn && res.body.fields.unitPrice && res.body.fields.vatCategory);
      assert.equal((await call('POST', '/api/items', A.owner, item({ code: 'BAD-2', unitPrice: 'abc' }))).status, 400);
      assert.equal((await call('POST', '/api/items', A.owner, item({ code: 'BAD-3', unitPrice: { $gt: 0 } }))).status, 400);
    });

    it('makes up a code when it is left blank', async () => {
      const first = await call('POST', '/api/items', A.owner, item({ code: '' }));
      const second = await call('POST', '/api/items', A.owner, item({ code: '', category: 'Goods' }));
      assert.match(first.body.item.code, /^SRV-\d{3}$/);
      assert.match(second.body.item.code, /^PRD-\d{3}$/);
    });

    it('deactivates (hidden from the picker, still listed), reactivates, and deletes only if never used', async () => {
      const it1 = (await call('POST', '/api/items', A.owner, item({ code: 'LIFE-1' }))).body.item;
      assert.ok((await call('GET', '/api/items/pick?q=LIFE', A.cashier)).body.items.some((i) => i.id === it1.id));
      await call('POST', `/api/items/${it1.id}/deactivate`, A.accountant);
      assert.ok(!(await call('GET', '/api/items/pick?q=LIFE', A.cashier)).body.items.some((i) => i.id === it1.id));
      assert.ok((await call('GET', '/api/items?q=LIFE', A.owner)).body.items.some((i) => i.id === it1.id && !i.isActive));
      await call('POST', `/api/items/${it1.id}/reactivate`, A.accountant);
      assert.ok((await call('GET', '/api/items/pick?q=LIFE', A.cashier)).body.items.some((i) => i.id === it1.id));

      const used = (await call('POST', '/api/items', A.owner, item({ code: 'USED-1' }))).body.item;
      await models.Invoice.create({ companyId: A.owner.companyId, createdBy: A.owner._id, invoiceType: 'simplified', itemIds: [used.id] });
      assert.equal((await call('GET', '/api/items', A.owner)).body.items.find((i) => i.id === used.id).inUse, true);
      assert.equal((await call('DELETE', `/api/items/${used.id}`, A.owner)).status, 409);
      assert.equal((await call('DELETE', `/api/items/${it1.id}`, A.owner)).status, 200);
      assert.equal((await call('GET', `/api/items/${it1.id}`, A.owner)).status, 404);
    });
  });

  // ---------------------------------------------------------------- roles
  describe('Roles are enforced by the server', () => {
    let customerId, itemId;
    before(async () => {
      customerId = (await call('GET', '/api/customers', A.owner)).body.customers[0].id;
      itemId = (await call('GET', '/api/items', A.owner)).body.items[0].id;
    });

    it('lets the accountant manage both', async () => {
      assert.equal((await call('POST', '/api/customers', A.accountant, { type: 'individual', nameEn: 'By accountant' })).status, 201);
      assert.equal((await call('POST', '/api/items', A.accountant, item({ code: 'ACC-1' }))).status, 201);
    });

    it('lets the viewer see both and change nothing', async () => {
      assert.equal((await call('GET', '/api/customers', A.viewer)).status, 200);
      assert.equal((await call('GET', `/api/customers/${customerId}`, A.viewer)).status, 200);
      assert.equal((await call('GET', '/api/items', A.viewer)).status, 200);
      assert.equal((await call('GET', `/api/items/${itemId}`, A.viewer)).status, 200);
      const attempts = [
        ['POST', '/api/customers', { type: 'individual', nameEn: 'x' }],
        ['PUT', `/api/customers/${customerId}`, business()],
        ['POST', `/api/customers/${customerId}/deactivate`],
        ['POST', `/api/customers/${customerId}/reactivate`],
        ['DELETE', `/api/customers/${customerId}`],
        ['POST', '/api/items', item({ code: 'V-1' })],
        ['PUT', `/api/items/${itemId}`, item()],
        ['POST', `/api/items/${itemId}/deactivate`],
        ['POST', `/api/items/${itemId}/reactivate`],
        ['DELETE', `/api/items/${itemId}`],
      ];
      for (const [method, path, body] of attempts) {
        assert.equal((await call(method, path, A.viewer, body)).status, 403, `viewer ${method} ${path}`);
      }
      assert.equal((await call('GET', '/api/customers/pick', A.viewer)).status, 403, 'viewers cannot create invoices');
      assert.equal((await models.Customer.findById(customerId)).isActive, true);
    });

    it('keeps the cashier out of both screens\' data, and lets them only search active records for an invoice', async () => {
      const attempts = [
        ['GET', '/api/customers'], ['GET', `/api/customers/${customerId}`], ['POST', '/api/customers', business()],
        ['PUT', `/api/customers/${customerId}`, business()], ['POST', `/api/customers/${customerId}/deactivate`], ['DELETE', `/api/customers/${customerId}`],
        ['GET', '/api/items'], ['GET', `/api/items/${itemId}`], ['POST', '/api/items', item({ code: 'C-1' })],
        ['PUT', `/api/items/${itemId}`, item()], ['POST', `/api/items/${itemId}/deactivate`], ['DELETE', `/api/items/${itemId}`],
      ];
      for (const [method, path, body] of attempts) {
        assert.equal((await call(method, path, A.cashier, body)).status, 403, `cashier ${method} ${path}`);
      }
      const customers = await call('GET', '/api/customers/pick?q=noor', A.cashier);
      assert.equal(customers.status, 200);
      assert.ok(customers.body.customers.length >= 1);
      assert.ok(customers.body.customers.every((c) => !('email' in c) && !('phone' in c)), 'the picker shares only what an invoice needs');
      assert.equal((await call('GET', '/api/items/pick', A.cashier)).status, 200);
    });

    it('refuses everything without signing in', async () => {
      for (const path of ['/api/customers', '/api/customers/pick', '/api/items', '/api/items/pick']) {
        assert.equal((await call('GET', path, null)).status, 401);
      }
      assert.equal((await call('POST', '/api/customers', null, business())).status, 401);
    });

    it('stops working for a removed team member straight away', async () => {
      await models.User.updateOne({ _id: A.viewer._id }, { status: 'removed' });
      assert.equal((await call('GET', '/api/customers', A.viewer)).status, 401);
      await models.User.updateOne({ _id: A.viewer._id }, { status: 'active' });
    });
  });

  // ---------------------------------------------------------------- isolation
  describe('One company never reaches another company\'s records', () => {
    let secret, secretItem;
    before(async () => {
      secret = (await call('POST', '/api/customers', B.owner, business({ nameEn: 'Zeta Confidential Ltd', vatNumber: '300000000000013' }))).body.customer;
      secretItem = (await call('POST', '/api/items', B.owner, item({ code: 'ZETA-1', nameEn: 'Zeta secret service' }))).body.item;
    });

    it('does not show it in lists, searches or pickers', async () => {
      for (const who of [A.owner, A.accountant, A.viewer, A.cashier]) {
        if (who !== A.cashier) {
          assert.ok(!(await call('GET', '/api/customers', who)).body.customers.some((c) => c.id === secret.id));
          assert.equal((await call('GET', '/api/customers?q=zeta', who)).body.customers.length, 0);
          assert.equal((await call('GET', '/api/customers?q=300000000000013', who)).body.customers.length, 0);
          assert.equal((await call('GET', '/api/items?q=zeta', who)).body.items.length, 0);
        } else {
          assert.equal((await call('GET', '/api/customers/pick?q=zeta', who)).body.customers.length, 0);
          assert.equal((await call('GET', '/api/items/pick?q=zeta', who)).body.items.length, 0);
        }
      }
      assert.equal((await call('GET', '/api/customers?q=zeta', B.owner)).body.customers.length, 1);
    });

    it('answers "not found" to a direct request for it, whatever the request does', async () => {
      const before = JSON.stringify(await models.Customer.findById(secret.id));
      const beforeItem = JSON.stringify(await models.Item.findById(secretItem.id));
      for (const who of [A.owner, A.accountant]) {
        const requests = [
          ['GET', `/api/customers/${secret.id}`], ['PUT', `/api/customers/${secret.id}`, business({ nameEn: 'Hacked' })],
          ['POST', `/api/customers/${secret.id}/deactivate`], ['POST', `/api/customers/${secret.id}/reactivate`], ['DELETE', `/api/customers/${secret.id}`],
          ['GET', `/api/items/${secretItem.id}`], ['PUT', `/api/items/${secretItem.id}`, item({ code: 'HACK', nameEn: 'Hacked' })],
          ['POST', `/api/items/${secretItem.id}/deactivate`], ['POST', `/api/items/${secretItem.id}/reactivate`], ['DELETE', `/api/items/${secretItem.id}`],
        ];
        for (const [method, path, body] of requests) {
          assert.equal((await call(method, path, who, body)).status, 404, `${method} ${path}`);
        }
      }
      assert.equal(JSON.stringify(await models.Customer.findById(secret.id)), before, 'the other company\'s customer changed');
      assert.equal(JSON.stringify(await models.Item.findById(secretItem.id)), beforeItem, 'the other company\'s item changed');
    });

    it('ignores a companyId sent in a request body', async () => {
      const res = await call('POST', '/api/customers', A.owner, business({ nameEn: 'Mine', companyId: String(B.owner.companyId) }));
      assert.equal(String((await models.Customer.findById(res.body.customer.id)).companyId), String(A.owner.companyId));
      const res2 = await call('POST', '/api/items', A.owner, item({ code: 'MINE-1', companyId: String(B.owner.companyId) }));
      assert.equal(String((await models.Item.findById(res2.body.item.id)).companyId), String(A.owner.companyId));
    });

    it('is not fooled by query operators or odd ids', async () => {
      const operator = await call('GET', '/api/customers?q[$ne]=x&status[$ne]=x&type[$ne]=x', A.owner);
      assert.equal(operator.status, 200);
      assert.ok(!operator.body.customers.some((c) => c.id === secret.id));
      assert.equal((await call('GET', '/api/customers/not-an-id', A.owner)).status, 404);
      assert.equal((await call('GET', '/api/items/%7B%22%24ne%22%3Anull%7D', A.owner)).status, 404);
      const object = await call('POST', '/api/customers', A.owner, { type: { $ne: 'x' }, nameEn: { $ne: '' } });
      assert.equal(object.status, 400);
    });

    it('treats the two companies\' item codes as separate', async () => {
      const mine = (await call('GET', '/api/items?q=CONS-1', A.owner)).body.items;
      const theirs = (await call('GET', '/api/items?q=CONS-1', B.owner)).body.items;
      assert.equal(mine.length, 1);
      assert.equal(theirs.length, 1);
      assert.notEqual(mine[0].id, theirs[0].id);
    });
  });
});
