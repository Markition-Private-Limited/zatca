// Staging: the cron address only answers Vercel, development addresses refuse with 403, and a client address behind
// Vercel's proxy is the one Vercel reports. Uses its own database (the name plus "_staging").
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = !BASE_URI;
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_staging$2') : '';

describe('Staging safeguards', { skip }, () => {
  let server, base;
  const SECRET = 'cron-secret-for-tests-only-0123456789';
  const get = (path, headers = {}) => fetch(base + path, { headers }).then(async (r) => ({ status: r.status, body: await r.json().catch(() => null), headers: r.headers }));

  before(async () => {
    assert.match(new URL(URI).pathname.slice(1), /test/i);
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    process.env.CRON_SECRET = SECRET;
    process.env.STAGING = 'true';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    const { createApp } = await import('./app.js');
    server = createApp().listen(0);
    base = `http://127.0.0.1:${server.address().port}`;
  });
  after(async () => {
    delete process.env.STAGING;
    delete process.env.CRON_SECRET;
    await new Promise((r) => server.close(r));
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it('cron: refuses everyone but the caller that holds the secret', async () => {
    assert.equal((await get('/api/cron/daily')).status, 401);
    assert.equal((await get('/api/cron/daily', { Authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await get('/api/cron/daily', { Authorization: `Bearer ${SECRET}x` })).status, 401);
    assert.equal((await get('/api/cron/daily', { Authorization: SECRET })).status, 401);
    const ok = await get('/api/cron/daily', { Authorization: `Bearer ${SECRET}` });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.ok, true);
    assert.equal(typeof ok.body.sending, 'object');
  });

  it('cron: "Bearer" then any number of spaces is fine, spaces at the end are ignored, the secret itself is exact', async () => {
    for (const h of [`Bearer ${SECRET}`, `Bearer   ${SECRET}`, `Bearer ${SECRET}   `, `Bearer     ${SECRET} `]) {
      assert.equal((await get('/api/cron/zatca', { Authorization: h })).status, 200, JSON.stringify(h));
    }
    for (const h of [`Bearer ${SECRET.toUpperCase()}`, `Bearer ${SECRET.slice(1)}`, `Bearer${SECRET}`, `bearer ${SECRET}`, `Bearer ${SECRET} x`, 'Bearer ', 'Bearer    ']) {
      assert.equal((await get('/api/cron/zatca', { Authorization: h })).status, 401, JSON.stringify(h));
    }
  });

  it('cron: with no secret set nobody can call it', async () => {
    delete process.env.CRON_SECRET;
    assert.equal((await get('/api/cron/daily', { Authorization: 'Bearer ' })).status, 401);
    assert.equal((await get('/api/cron/daily', { Authorization: 'Bearer undefined' })).status, 401);
    process.env.CRON_SECRET = SECRET;
  });

  it('development addresses all answer 403 on staging', async () => {
    for (const p of ['/api/dev/status', '/api/dev/login', '/api/dev/reset']) {
      for (const method of ['GET', 'POST']) {
        const r = await fetch(base + p, { method });
        assert.equal(r.status, 403, `${method} ${p}`);
      }
    }
  });

  it('behind the proxy, the client address is the one Vercel reports', async () => {
    const { default: express } = await import('express');
    // the same setting the app makes on staging, shown on a bare app
    const a = express();
    a.set('trust proxy', 1);
    a.get('/ip', (req, res) => res.json({ ip: req.ip }));
    const s = a.listen(0);
    const r = await fetch(`http://127.0.0.1:${s.address().port}/ip`, { headers: { 'X-Forwarded-For': '203.0.113.7' } }).then((x) => x.json());
    s.close();
    assert.equal(r.ip, '203.0.113.7');
    const { createApp } = await import('./app.js');
    assert.equal(createApp().get('trust proxy'), 1);
  });
});
