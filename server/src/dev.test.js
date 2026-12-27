// Development mode: auto sign-in (always as the owner) and reset work only when DEV_MODE is on, outside production, for local
// requests; everywhere else they are refused. Needs MongoDB: set TEST_MONGO_URI (database name must contain "test").
// This file uses its own database (the name plus "_dev").
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import mongoose from 'mongoose';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = !BASE_URI;
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_dev$2') : '';

describe('Development mode', { skip }, () => {
  let server, port, M;
  const saved = { DEV_MODE: process.env.DEV_MODE, NODE_ENV: process.env.NODE_ENV };

  async function call(method, path, { cookie, body, headers = {} } = {}) {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const type = res.headers.get('content-type') || '';
    const out = type.includes('json') ? await res.json().catch(() => null) : Buffer.from(await res.arrayBuffer());
    const cookieOut = (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
    return { status: res.status, body: out, cookie: cookieOut };
  }
  const devLogin = async () => {
    const r = await call('POST', '/api/dev/login', { body: {} });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return r;
  };
  const dev = (on) => { process.env.DEV_MODE = on ? 'true' : 'false'; process.env.NODE_ENV = 'test'; };

  before(async () => {
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('./app.js');
    M = {
      Company: (await import('./models/Company.js')).Company,
      Invoice: (await import('./models/Invoice.js')).Invoice,
      Customer: (await import('./models/Customer.js')).Customer,
      Item: (await import('./models/Item.js')).Item,
      User: (await import('./models/User.js')).User,
    };
    await M.Invoice.init();
    server = createApp().listen(0);
    port = server.address().port;
  });

  after(async () => {
    server?.close();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('is off by default: it says so, and refuses auto sign-in and reset', async () => {
    dev(false);
    const status = await call('GET', '/api/dev/status');
    assert.equal(status.status, 200);
    assert.equal(status.body.enabled, false);
    assert.equal((await call('POST', '/api/dev/login', { body: { role: 'owner' } })).status, 403);
    assert.equal((await call('POST', '/api/dev/reset', { body: {} })).status, 403);
    assert.equal((await call('GET', '/api/auth/me')).status, 401, 'nobody is signed in');
    assert.equal(await M.Company.countDocuments({ isTestCompany: true }), 0, 'no test company was created');
  });

  it('is refused in production even when DEV_MODE is on', async () => {
    process.env.DEV_MODE = 'true';
    process.env.NODE_ENV = 'production';
    assert.equal((await call('GET', '/api/dev/status')).body.enabled, false);
    assert.equal((await call('POST', '/api/dev/login', { body: { role: 'owner' } })).status, 403);
    assert.equal((await call('POST', '/api/dev/reset', { body: {} })).status, 403);
    assert.equal(await M.Company.countDocuments({ isTestCompany: true }), 0);
  });

  it('is refused for a request that is not clearly local (public host name, or through a proxy)', async () => {
    dev(true);
    const viaHost = await new Promise((resolve) => {
      const req = http.request({ host: '127.0.0.1', port, path: '/api/dev/status', headers: { Host: 'invoices.example.com' } }, (res) => {
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => resolve(JSON.parse(data)));
      });
      req.end();
    });
    assert.equal(viaHost.enabled, false);
    assert.equal((await call('GET', '/api/dev/status', { headers: { 'X-Forwarded-For': '203.0.113.9' } })).body.enabled, false);
    assert.equal((await call('POST', '/api/dev/login', { body: { role: 'owner' }, headers: { 'X-Forwarded-For': '203.0.113.9' } })).status, 403);
  });

  it('several sign-ins arriving together on a fresh database all succeed and make one test company', async () => {
    dev(true);
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => call('POST', '/api/dev/login', { body: {} })));
    assert.deepEqual(results.map((r) => r.status), [200, 200, 200, 200, 200, 200]);
    assert.equal(await M.Company.countDocuments({ isTestCompany: true }), 1);
    assert.equal(await M.User.countDocuments({ email: /@dev\.test$/ }), 1);
  });

  it('signs in as the owner of a complete, clearly marked test company, customers and items', async () => {
    dev(true);
    assert.equal((await call('GET', '/api/dev/status')).body.enabled, true);
    const owner = await devLogin();
    const me = await call('GET', '/api/auth/me', { cookie: owner.cookie });
    assert.equal(me.body.user.role, 'owner');
    assert.equal(me.body.user.company.isTestCompany, true);
    assert.equal(me.body.user.company.isProfileComplete, true);
    assert.match(me.body.user.company.legalNameEn, /TEST/);
    assert.match(me.body.user.company.vatNumber, /^3\d{13}3$/);
    assert.equal(await M.Customer.countDocuments({ companyId: me.body.user.companyId }), 3);
    assert.equal(await M.Item.countDocuments({ companyId: me.body.user.companyId }), 4);
    // asking for another role still gives the owner: development mode never signs in as anyone else
    const other = await call('POST', '/api/dev/login', { body: { role: 'viewer' } });
    assert.equal(other.body.user.role, 'owner');
    assert.equal(await M.User.countDocuments({ companyId: me.body.user.companyId }), 1);
    assert.equal(await M.Company.countDocuments({ isTestCompany: true }), 1, 'signing in again does not make another test company');
  });

  it('keeps every rule: issue a simplified invoice at once and get its PDF; role limits still hold', async () => {
    dev(true);
    const owner = await devLogin();
    const items = (await call('GET', '/api/items/pick', { cookie: owner.cookie })).body.items;
    const made = await call('POST', '/api/invoices', { cookie: owner.cookie, body: { invoiceType: 'simplified', issue: true, lines: [{ itemId: items[0].id, quantity: 2, unitPrice: items[0].unitPrice, discount: 0 }] } });
    assert.equal(made.status, 201, JSON.stringify(made.body));
    assert.match(made.body.invoice.number, /^INV-\d{6}$/);
    const pdf = await call('GET', `/api/invoices/${made.body.invoice.id}/pdf`, { cookie: owner.cookie });
    assert.equal(pdf.status, 200);
    assert.equal(pdf.body.subarray(0, 5).toString(), '%PDF-');
    // edit of an issued invoice is still refused
    assert.equal((await call('PUT', `/api/invoices/${made.body.invoice.id}`, { cookie: owner.cookie, body: { invoiceType: 'simplified', lines: [] } })).status, 409);
    // the role limits are the normal ones: check them with ordinary users of the test company
    const { signAuthToken } = await import('./utils/tokens.js');
    const mint = async (role) => {
      const u = await M.User.create({ email: `${role}@limits.test`, mobile: '0500000005', passwordHash: await M.User.hashPassword('password123'), companyId: items[0].companyId || (await M.Company.findOne({ isTestCompany: true }))._id, role, status: 'active' });
      return { cookie: `token=${signAuthToken(u)}` };
    };
    const cashier = await mint('cashier');
    assert.equal((await call('GET', '/api/reports/register', { cookie: cashier.cookie })).status, 403);
    assert.equal((await call('GET', '/api/invoices/export', { cookie: cashier.cookie })).status, 403);
    const viewer = await mint('viewer');
    assert.equal((await call('POST', '/api/invoices', { cookie: viewer.cookie, body: { invoiceType: 'simplified', lines: [] } })).status, 403);
    assert.equal((await call('GET', '/api/invoices', { cookie: viewer.cookie })).status, 200);
  });

  it('reset puts the test company back to its start, numbering included, and touches no other company', async () => {
    dev(true);
    // a real company with an invoice, customer and item of its own
    const real = await call('POST', '/api/auth/signup', { body: { email: 'real-owner@example.com', mobile: '0500000009', password: 'password123' } });
    assert.equal(real.status, 201);
    const realUser = await M.User.findOne({ email: 'real-owner@example.com' });
    await M.Customer.create({ companyId: realUser.companyId, type: 'individual', nameEn: 'Real Customer' });
    await M.Item.create({ companyId: realUser.companyId, code: 'REAL-1', unitPrice: 5, vatCategory: 'standard' });

    const owner = await devLogin();
    await call('POST', '/api/customers', { cookie: owner.cookie, body: { type: 'individual', nameEn: 'Extra' } });
    const testCompanyId = (await call('GET', '/api/auth/me', { cookie: owner.cookie })).body.user.companyId;
    assert.ok((await M.Invoice.countDocuments({ companyId: testCompanyId })) > 0);

    const r = await call('POST', '/api/dev/reset', { body: {} });
    assert.equal(r.status, 200);
    assert.equal(await M.Invoice.countDocuments({ companyId: testCompanyId }), 0);
    assert.equal(await M.Customer.countDocuments({ companyId: testCompanyId }), 3);
    assert.equal(await M.Item.countDocuments({ companyId: testCompanyId }), 4);

    const items = (await call('GET', '/api/items/pick', { cookie: r.cookie })).body.items;
    const again = await call('POST', '/api/invoices', { cookie: r.cookie, body: { invoiceType: 'simplified', issue: true, lines: [{ itemId: items[0].id, quantity: 1, unitPrice: items[0].unitPrice, discount: 0 }] } });
    assert.equal(again.body.invoice.number, 'INV-000001');

    // the real company is exactly as it was
    assert.equal(await M.Customer.countDocuments({ companyId: realUser.companyId }), 1);
    assert.equal(await M.Item.countDocuments({ companyId: realUser.companyId }), 1);
    assert.equal(await M.User.countDocuments({ email: 'real-owner@example.com' }), 1);
    assert.equal((await M.Company.findById(realUser.companyId)).isTestCompany, false);
  });

  it('turning development mode off brings back normal sign-in: the test users cannot sign in with a password', async () => {
    dev(false);
    assert.equal((await call('POST', '/api/dev/login', { body: { role: 'owner' } })).status, 403);
    const r = await call('POST', '/api/auth/login', { body: { email: 'dev-owner@dev.test', password: 'password123' } });
    assert.equal(r.status, 401);
    assert.equal((await call('GET', '/api/auth/me')).status, 401);
  });
});
