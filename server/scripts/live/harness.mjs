// Live-sandbox harness (development only): starts the real app in this process on a throw-away local database, signs a
// company up, takes it through the real ZATCA SANDBOX onboarding (code 123345, the sandbox's fixed test code), and gives
// helpers to issue documents. Never talks to Simulation or Production. Needs local MongoDB (LIVE_MONGO_URI) and internet.
import mongoose from 'mongoose';

export async function startLive({ deps = {}, dbName = `zatca_live_${Date.now()}`, industry, vatNumber = '399999999900003' } = {}) {
  process.env.JWT_SECRET ||= 'live-harness-secret-for-local-use';
  process.env.CLIENT_URL ||= 'http://localhost:5173';
  process.env.ZATCA_KEY_SECRET ||= 'live-harness-key-secret-for-local-use-only';
  const uri = (process.env.LIVE_MONGO_URI || 'mongodb://127.0.0.1:27017/zatca_live').replace(/(\/[^/?]+)(\?|$)/, `/${dbName}$2`);
  await mongoose.connect(uri);
  await mongoose.connection.dropDatabase();
  const { createApp } = await import('../../src/app.js');
  const { User } = await import('../../src/models/User.js');
  const { signAuthToken } = await import('../../src/utils/tokens.js');
  const server = createApp(deps).listen(0);
  const base = `http://127.0.0.1:${server.address().port}`;
  const who = { token: '' };
  const call = async (method, path, body, token = who.token) => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, body: await res.json().catch(() => null) };
  };
  const email = `owner-${Date.now()}@example.com`;
  const su = await call('POST', '/api/auth/signup', { email, mobile: '0500000001', password: 'password123' }, '');
  if (su.status !== 201) throw new Error(`signup ${su.status}`);
  const owner = await User.findOne({ email });
  who.token = signAuthToken(owner);
  const c = await call('PUT', '/api/company', {
    legalNameEn: 'Al Manar Trading', legalNameAr: 'المنار للتجارة', vatNumber, crNumber: '1010010000',
    ...(industry ? { industry } : {}),
    address: { buildingNumber: '1111', streetName: 'Main Street', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222' },
  });
  if (c.status !== 200) throw new Error(`company ${c.status} ${JSON.stringify(c.body)}`);
  const api = { base, call, owner, companyId: String(owner.companyId), server, uri };
  api.onboard = async (extra = {}) => {
    const s = await call('POST', '/api/zatca/phase2/start', extra);
    if (s.status >= 300) throw new Error(`start ${s.status} ${JSON.stringify(s.body)}`);
    const o = await call('POST', '/api/zatca/phase2/otp', { otp: '123345', industry: 'Retail' });
    if (o.status >= 300) throw new Error(`otp ${o.status} ${JSON.stringify(o.body)}`);
    const t = await call('POST', '/api/zatca/phase2/tests');
    if (t.status >= 300) throw new Error(`tests ${t.status} ${JSON.stringify(t.body)}`);
    const f = await call('POST', '/api/zatca/phase2/finish');
    if (f.status >= 300) throw new Error(`finish ${f.status} ${JSON.stringify(f.body)}`);
    return f.body;
  };
  api.close = async () => { server.close(); await mongoose.connection.dropDatabase(); await mongoose.disconnect(); };
  return api;
}

export const line = (o = {}) => ({ nameEn: 'Consulting', nameAr: 'استشارات', quantity: 1, unitPrice: 100, discount: 0, vatCategory: 'standard', ...o });
