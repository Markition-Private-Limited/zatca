// Sign-up checks: each wrong field is named, the number is stored in one international form, nothing is created for a
// refused sign-up. Needs MongoDB: set TEST_MONGO_URI (database name must contain "test"); uses its own database (name + "_signup").
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const BASE_URI = process.env.TEST_MONGO_URI;
const skip = !BASE_URI;
const URI = BASE_URI ? BASE_URI.replace(/(\/[^/?]+)(\?|$)/, '$1_signup$2') : '';

describe('Sign-up validation', { skip }, () => {
  let server, port, User;
  const post = async (path, body) => {
    const res = await fetch(`http://127.0.0.1:${port}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const good = { email: 'new.owner@example.com', mobile: '+966 50 123 4567', password: 'abc12345' };

  before(async () => {
    process.env.JWT_SECRET ||= 'test-secret-for-tests-only';
    await mongoose.connect(URI);
    await mongoose.connection.dropDatabase();
    ({ User } = await import('./models/User.js'));
    const { createApp } = await import('./app.js');
    server = createApp().listen(0);
    port = server.address().port;
  });
  after(async () => {
    server?.close();
    if (mongoose.connection.readyState === 1) {
      await mongoose.connection.dropDatabase();
      await mongoose.disconnect();
    }
  });

  it('names every wrong field at once and creates nothing', async () => {
    const r = await post('/api/auth/signup', { email: 'not-an-email', mobile: '12345', password: 'short' });
    assert.equal(r.status, 400);
    assert.deepEqual(Object.keys(r.body.fields).sort(), ['email', 'mobile', 'password']);
    const empty = await post('/api/auth/signup', {});
    assert.deepEqual(Object.keys(empty.body.fields).sort(), ['email', 'mobile', 'password']);
    assert.equal(await User.countDocuments(), 0);
  });

  it('refuses a password without a letter or without a number, and one that is too long', async () => {
    for (const password of ['abcdefgh', '12345678', 'a1'.repeat(37)]) {
      const r = await post('/api/auth/signup', { ...good, password });
      assert.equal(r.status, 400, password);
      assert.ok(r.body.fields.password);
      assert.equal(r.body.fields.email, undefined);
      assert.equal(r.body.fields.mobile, undefined);
    }
  });

  it('refuses a Saudi number that is not a mobile, but accepts other countries', async () => {
    assert.ok((await post('/api/auth/signup', { ...good, mobile: '+966 40 123 4567' })).body.fields.mobile);
    assert.equal((await post('/api/auth/signup', { ...good, email: 'uae@example.com', mobile: '+971 50 123 4567' })).status, 201);
    assert.equal((await User.findOne({ email: 'uae@example.com' })).mobile, '+971501234567');
  });

  it('stores the number in one international form, whichever way it was typed', async () => {
    const r = await post('/api/auth/signup', { ...good, mobile: '0501234567' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.equal((await User.findOne({ email: good.email })).mobile, '+966501234567');
  });

  it('trims the email, and an existing account still answers 409 with the sign-in action', async () => {
    const r = await post('/api/auth/signup', { ...good, email: `  ${good.email.toUpperCase()}  ` });
    assert.equal(r.status, 409);
    assert.equal(r.body.action, 'sign_in');
  });
});
