// Renewal against ZATCA's real SANDBOX (development only): onboard, report two documents, renew the certificate with the
// sandbox's test code, then check that numbering and the chain go on and the next document is Reported.
// Never Simulation or Production.   node scripts/live/renewal-live.mjs
import { startLive, line } from './harness.mjs';

const live = await startLive({ dbName: `zatca_renew_live_${Date.now()}` });
const { Invoice } = await import('../../src/models/Invoice.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
const { AuditLog } = await import('../../src/models/AuditLog.js');
const S = await import('../../src/zatca/submission.js');
const { certificateValidity } = await import('../../src/zatca/x509.js');
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  | ' + extra : ''}`); if (!cond) bad += 1; };
const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' } };
const simp = () => live.call('POST', '/api/invoices', { invoiceType: 'simplified', lines: [line()], issue: true });
const std = () => live.call('POST', '/api/invoices', { invoiceType: 'standard', buyer, lines: [line()], issue: true });
const send = () => S.processCompany(live.companyId);
const cert = async () => (await live.call('GET', '/api/zatca/phase2')).body.certificate;

await live.onboard();
S.configureSubmission({ autoKick: false });

const a = await simp();
const b = await std();
await send();
const da = await Invoice.findById(a.body.invoice.id);
const db = await Invoice.findById(b.body.invoice.id);
ok('before renewal: the simplified invoice is Reported and the standard one Cleared', da.zatca.status === 'reported' && db.zatca.status === 'cleared', `${da.zatca.status}/${db.zatca.status}`);
const last = await Invoice.findOne({ companyId: live.companyId }).sort({ 'zatca.icv': -1 });
const before = await cert();
console.log('   certificate before: signs with the', before.kind, 'certificate, ends', before.expiresAt, 'serial ...' + String(before.serial).slice(-6));

const r = await live.call('POST', '/api/zatca/phase2/renew', { otp: '123345' });
ok('renewal accepted by the sandbox', r.status === 200, r.status === 200 ? '' : JSON.stringify(r.body));
const after = await cert();
console.log('   certificate after : signs with the', after?.kind, 'certificate, ends', after?.expiresAt, 'serial ...' + String(after?.serial).slice(-6));
ok('a new certificate is in place (new serial, in date)', after && after.serial !== before.serial && after.state !== 'expired');
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId });
ok('the stored expiry equals the certificate it signs with', ob && new Date(after.expiresAt).getTime() === certificateValidity(ob.complianceCertificate).validTo.getTime());

const c = await simp();
const d2 = await std();
ok('the next documents are issued', c.status === 201 && d2.status === 201, `${c.status}/${d2.status}`);
await send();
const dc = await Invoice.findById(c.body.invoice.id);
const dd = await Invoice.findById(d2.body.invoice.id);
ok('after renewal: the simplified invoice becomes Reported', dc.zatca.status === 'reported', dc.zatca.status);
ok('after renewal: the standard invoice becomes Cleared', dd.zatca.status === 'cleared', dd.zatca.status);
ok('numbering continues (no gap, no restart)', dc.sequence === last.sequence + 1 && dd.sequence === last.sequence + 2, `${last.sequence} -> ${dc.sequence}, ${dd.sequence}`);
ok('the counter continues', dc.zatca.icv === last.zatca.icv + 1 && dd.zatca.icv === last.zatca.icv + 2, `${last.zatca.icv} -> ${dc.zatca.icv}, ${dd.zatca.icv}`);
ok('the hash chain continues across the renewal', dc.zatca.previousHash === last.zatca.hash && dd.zatca.previousHash === dc.zatca.hash);
const actions = (await AuditLog.find({ companyId: live.companyId }).lean()).map((x) => x.action);
ok('the renewal is in the audit log', actions.includes('zatca.renewal_started') && actions.includes('zatca.renewal_completed'));

await live.close();
console.log(bad ? `${bad} FAILED` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
