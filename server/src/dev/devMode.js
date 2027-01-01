// Development mode: opening the app skips the sign-in step and lands on the Dashboard as the test company's owner.
//
// It exists only when the app was started with `npm run dev` (DEV_MODE=true) outside production, and only for requests
// that come from this computer. Everything here is refused otherwise, so a deployed server never has it.
// It changes nothing about how roles, numbering or invoices behave: it only signs in a test user.
import crypto from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';
import { Company } from '../models/Company.js';
import { User } from '../models/User.js';
import { Customer } from '../models/Customer.js';
import { Item } from '../models/Item.js';
import { Invoice } from '../models/Invoice.js';
import { AuditLog } from '../models/AuditLog.js';
import { Invite } from '../models/Invite.js';
import { signAuthToken } from '../utils/tokens.js';
import { COOKIE_OPTIONS, userPublicShape } from '../controllers/authController.js';
import { wrap } from '../utils/http.js';
import * as zatcaSwitches from '../zatca/devSwitches.js';
import { runZatcaJob } from '../zatca/submission.js';
import { certificateReminders } from '../zatca/certReminders.js';
import { DAY_MS, certificateSummary } from '../zatca/expiry.js';

const LOOPBACK = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

export const isDevMode = () => process.env.DEV_MODE === 'true' && process.env.NODE_ENV !== 'production';

// the request must come from this computer, addressed to a local name (not through a proxy or a public host name)
export function isLocalRequest(req) {
  const host = String(req.headers.host || '').replace(/:\d+$/, '').toLowerCase();
  return LOOPBACK.has(req.socket?.remoteAddress) && LOCAL_HOSTS.has(host) && !req.headers['x-forwarded-for'];
}

const devEnabled = (req) => isDevMode() && isLocalRequest(req);

const DEV_EMAIL = (role) => `dev-${role}@dev.test`;

const COMPANY = {
  isTestCompany: true,
  legalNameEn: 'TEST COMPANY (dev only)',
  legalNameAr: 'شركة اختبار (للتطوير فقط)',
  vatNumber: '300000000000003',
  crNumber: '1010000000',
  address: { buildingNumber: '1111', streetName: 'King Fahd Road', district: 'Al Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '2222', country: 'SA' },
};

const CUSTOMERS = [
  {
    type: 'business', nameEn: 'Test Buyer Trading', nameAr: 'شركة المشتري للتجارة', vatNumber: '300000000000003', idType: 'CRN', idNumber: '1010123456',
    address: { buildingNumber: '1234', streetName: 'Prince Sultan Street', district: 'Al Malaz', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' },
    email: 'buyer@dev.test',
  },
  {
    type: 'business', nameEn: 'Test Contracting Co', nameAr: 'شركة المقاولات التجريبية', vatNumber: '399999999999993', idType: 'CRN', idNumber: '4030111222',
    address: { buildingNumber: '2200', streetName: 'Tahlia Street', district: 'Al Rawdah', city: 'Jeddah', postalCode: '23434', additionalNumber: '1020' },
  },
  { type: 'individual', nameEn: 'Test Customer', nameAr: 'عميل تجريبي', idType: 'NAT', idNumber: '1098765432' },
];

const ITEMS = [
  { nameEn: 'Consulting services', nameAr: 'خدمات استشارية', category: 'Services', code: 'SRV-1', unit: 'hour', unitPrice: 100, vatCategory: 'standard' },
  { nameEn: 'Coffee beans 1kg', nameAr: 'حبوب قهوة 1 كجم', category: 'Goods', code: 'GD-1', unit: 'kg', unitPrice: 49.99, vatCategory: 'standard' },
  { nameEn: 'Export freight', nameAr: 'شحن للتصدير', category: 'Services', code: 'SRV-2', unit: 'trip', unitPrice: 200, vatCategory: 'zero_rated', exemptionReasonCode: 'VATEX-SA-32' },
  { nameEn: 'Bank fee', nameAr: 'رسوم مصرفية', category: 'Services', code: 'SRV-3', unit: 'fee', unitPrice: 25, vatCategory: 'exempt', exemptionReasonCode: 'VATEX-SA-29' },
];

const trialEnd = () => new Date(Date.now() + 10 * 24 * 60 * 60 * 1000);

// The test company and its four users, created if missing. Their passwords are random and never shown: the only way
// in is the dev sign-in above.
// Two requests can arrive together (the screens ask more than once while they open), so these run one at a time.
let queue = Promise.resolve();
const oneAtATime = (job) => {
  const run = queue.then(job, job);
  queue = run.catch(() => {});
  return run;
};

export const ensureDevWorkspace = () => oneAtATime(createWorkspaceIfMissing);

async function createWorkspaceIfMissing() {
  let company = await Company.findOne({ isTestCompany: true });
  if (!company) {
    const ownerId = new mongoose.Types.ObjectId();
    company = await Company.create({ ...COMPANY, ownerId, trialEndsAt: trialEnd() });
    company.ownerId = ownerId;
    await company.save();
  }
  const users = {};
  for (const role of ['owner']) { // only the owner: development mode never signs in as another role
    let user = await User.findOne({ email: DEV_EMAIL(role) });
    if (!user) {
      const passwordHash = await User.hashPassword(crypto.randomBytes(24).toString('hex'));
      user = await User.create({
        ...(role === 'owner' ? { _id: company.ownerId } : {}),
        email: DEV_EMAIL(role), mobile: '0500000000', passwordHash, companyId: company._id, role, status: 'active',
      });
    }
    users.owner = user;
  }
  if ((await Customer.countDocuments({ companyId: company._id })) === 0) await Customer.insertMany(CUSTOMERS.map((c) => ({ ...c, companyId: company._id })));
  if ((await Item.countDocuments({ companyId: company._id })) === 0) await Item.insertMany(ITEMS.map((i) => ({ ...i, companyId: company._id })));
  return { company, users };
}

// Back to the starting state. Only the test company's records are touched: every delete below is filtered by its id.
export const resetDevWorkspace = () => oneAtATime(resetWorkspace);

async function resetWorkspace() {
  const company = await Company.findOne({ isTestCompany: true });
  if (company) {
    const companyId = company._id;
    await Invoice.deleteMany({ companyId });
    await Customer.deleteMany({ companyId });
    await Item.deleteMany({ companyId });
    await AuditLog.deleteMany({ companyId });
    await Invite.deleteMany({ companyId });
    await User.deleteMany({ companyId, email: { $nin: [DEV_EMAIL('owner')] } });
    await Company.updateOne({ _id: companyId, isTestCompany: true }, { $set: { ...COMPANY, trialStartedAt: new Date(), trialEndsAt: trialEnd() }, $unset: { logo: '', logoUpdatedAt: '' } });
    await User.updateMany({ companyId }, { $set: { status: 'active', failedLoginAttempts: 0, lockUntil: null } });
  }
  return createWorkspaceIfMissing();
}

export function devRoutes() {
  const router = Router();

  // on staging every development address refuses, even the status question
  if (process.env.STAGING === 'true') {
    router.use((_req, res) => res.status(403).json({ error: 'Development mode is off.' }));
    return router;
  }

  // always answers, so the screens can ask; it says "no" everywhere except local development
  router.get('/status', (req, res) => res.json({ enabled: devEnabled(req) }));

  router.use((req, res, next) => (devEnabled(req) ? next() : res.status(403).json({ error: 'Development mode is off.' })));

  router.post('/login', wrap(async (req, res) => {
    const { company, users } = await ensureDevWorkspace();
    res.cookie('token', signAuthToken(users.owner), COOKIE_OPTIONS);
    return res.json({ user: userPublicShape(users.owner, company) });
  }));

  // testing tools for sending to ZATCA (never on a deployed server: devEnabled is false there)
  router.get('/zatca', (req, res) => res.json(zatcaSwitches.switchState()));
  router.post('/zatca/unreachable', (req, res) => { zatcaSwitches.setUnreachable(req.body?.on === true); res.json(zatcaSwitches.switchState()); });
  router.post('/zatca/advance-clock', (req, res) => {
    try { zatcaSwitches.advanceClock(req.body?.hours); } catch (err) { return res.status(400).json({ error: err.message }); }
    return res.json(zatcaSwitches.switchState());
  });
  router.post('/zatca/reset-switches', (req, res) => { zatcaSwitches.resetSwitches(); res.json(zatcaSwitches.switchState()); });
  router.post('/zatca/run-now', wrap(async (req, res) => res.json(await runZatcaJob())));

  // Pretend a company's signing certificate ends on another date, to try the reminders, the banner and the expired block.
  //   body: { days: 14 } (from now, may be negative) or { date: "2031-12-31T00:00:00Z" } or { clear: true }; companyId (default: the test company)
  // It is held in memory only: nothing stored is changed, and a restart forgets it. Refused unless this is local development.
  router.post('/zatca/certificate-expiry', wrap(async (req, res) => {
    const company = req.body?.companyId ? { _id: req.body.companyId } : await Company.findOne({ isTestCompany: true }).select('_id');
    if (!company) return res.status(404).json({ error: 'No company found.' });
    try {
      if (req.body?.clear === true) zatcaSwitches.setCertificateExpiry(company._id, null);
      else if (Number.isFinite(Number(req.body?.days)) && req.body?.days !== null && req.body?.days !== '') zatcaSwitches.setCertificateExpiry(company._id, new Date(Date.now() + Number(req.body.days) * DAY_MS));
      else if (req.body?.date) zatcaSwitches.setCertificateExpiry(company._id, req.body.date);
      else return res.status(400).json({ error: 'Give days, date or clear.' });
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    return res.json({ companyId: String(company._id), certificate: await certificateSummary(company._id) });
  }));
  // run the reminder check now (the cron job does this every few minutes)
  router.post('/zatca/run-reminders', wrap(async (req, res) => res.json(await certificateReminders())));

  router.post('/reset', wrap(async (req, res) => {
    const { company, users } = await resetDevWorkspace();
    res.cookie('token', signAuthToken(users.owner), COOKIE_OPTIONS);
    return res.json({ user: userPublicShape(users.owner, company) });
  }));

  return router;
}
