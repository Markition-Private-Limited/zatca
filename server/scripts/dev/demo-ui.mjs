// Development only: starts the real app on a throw-away local database with one company (Phase 2, real ZATCA sandbox
// setup) and four documents in the four states the invoice page can show: Reported with warnings, Pending, Rejected,
// Cleared. ZATCA's answers for them are stand-ins, so the states are always the same. Used to take screenshots.
//   node scripts/dev/demo-ui.mjs      (prints the address, the e-mail and the password; stops with Ctrl+C)
import { startLive, line } from '../live/harness.mjs';

process.env.DEV_MODE = 'true'; // lets the screenshot script use the local testing tools (pretend expiry date) on this throw-away server

let mode = 'ok';
const msg = (code, message, type = 'WARNING', category = 'KSA') => ({ code, category, message, type });
const answers = {
  warn: { httpStatus: 202, outcome: 'accepted', warnings: [
    msg('certificate-issuer-name', 'The certificate issuer name is not the expected ZATCA issuer.'),
    msg('invalid-signing-certificate', 'The signing certificate is not issued by a ZATCA authority.'),
    msg('BR-KSA-F-08', '[BR-KSA-F-08] - The seller identification number (CRN) should be 10 digits.'),
    msg('BR-KSA-98', '[BR-KSA-98] - The simplified invoice should be submitted within 24 hours of issuing the invoice.'),
  ], errors: [] },
  down: { httpStatus: 0, outcome: 'retry', warnings: [], errors: [], note: 'ZATCA could not be reached.' },
  bad: { httpStatus: 400, outcome: 'rejected', warnings: [], errors: [
    msg('BR-KSA-37', 'The seller address building number must contain 4 digits.', 'ERROR'),
    msg('certificate-permissions', 'User only allowed to use the vat number that exists in the authentication certificate', 'ERROR', 'CERTIFICATE'),
  ] },
  clear: { httpStatus: 200, outcome: 'accepted', warnings: [], errors: [] },
};
const standIn = {
  isConfigured: () => true,
  async submitDocument({ kind, xmlBase64 }) {
    const a = answers[mode];
    return { startedAt: new Date(), endedAt: new Date(), ...a, clearedXml: kind === 'clearance' && a.outcome === 'accepted' ? Buffer.from(xmlBase64, 'base64').toString('utf8') : '' };
  },
};

const live = await startLive({ dbName: 'zatca_demo_ui', deps: { zatca: { submitClient: standIn, autoSend: false } } });
await live.onboard();
const S = await import('../../src/zatca/submission.js');
const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', crNumber: '1010010001', address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' } };
const make = async (invoiceType, m) => {
  const r = await live.call('POST', '/api/invoices', { invoiceType, ...(invoiceType === 'standard' ? { buyer } : {}), lines: [line(), line({ nameEn: 'Training day', nameAr: 'يوم تدريب', quantity: 2, unitPrice: 450 })], issue: true });
  mode = m;
  await S.processCompany(live.companyId, { now: new Date() });
  return r.body.invoice;
};
const out = {};
out.reportedWithWarnings = (await make('simplified', 'warn')).id;
out.rejected = (await make('standard', 'bad')).id;
out.cleared = (await make('standard', 'clear')).id;
out.pending = (await make('simplified', 'down')).id;
// a second, brand-new company that is still in Phase 1 and has an empty profile (for the reminder banner and the empty forms)
const fresh = `newcomer-${Date.now()}@example.com`;
await live.call('POST', '/api/auth/signup', { email: fresh, mobile: '0500000002', password: 'password123' }, '');
console.log('DEMO_READY ' + JSON.stringify({ base: live.base, email: live.owner.email, password: 'password123', newcomerEmail: fresh, ...out }));
setInterval(() => {}, 1 << 30);
