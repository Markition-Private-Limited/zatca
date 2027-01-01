// The DONE-WHEN checks against ZATCA's real SANDBOX (development only): real onboarding, real signing, real
// clearance/reporting calls. Never Simulation or Production.   node scripts/live/clearance-live.mjs
import { startLive, line } from './harness.mjs';

const live = await startLive({ dbName: `zatca_clr_${Date.now()}` });
const { Invoice } = await import('../../src/models/Invoice.js');
const { Company } = await import('../../src/models/Company.js');
const { ZatcaExchange } = await import('../../src/models/ZatcaExchange.js');
const { ZatcaOnboarding } = await import('../../src/models/ZatcaOnboarding.js');
const { AuditLog } = await import('../../src/models/AuditLog.js');
const S = await import('../../src/zatca/submission.js');
const dev = await import('../../src/zatca/devSwitches.js');
const zlib = (await import('node:zlib')).default;
let bad = 0;
const ok = (name, cond, extra = '') => { console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${extra ? '  | ' + extra : ''}`); if (!cond) bad += 1; };
const buyer = { nameEn: 'Al Noor Trading', nameAr: 'النور للتجارة', vatNumber: '300000000000003', address: { buildingNumber: '1234', streetName: 'King Fahd Road', district: 'Olaya', city: 'Riyadh', postalCode: '12211', additionalNumber: '5678' } };
const std = (extra = {}) => live.call('POST', '/api/invoices', { invoiceType: 'standard', buyer, lines: [line()], issue: true, ...extra });
const simp = (extra = {}) => live.call('POST', '/api/invoices', { invoiceType: 'simplified', lines: [line()], issue: true, ...extra });
const doc = (id) => Invoice.findById(id);
const send = () => S.processCompany(live.companyId);

await live.onboard();
S.configureSubmission({ autoKick: false });

// 1. standard invoice: waits, then Cleared by the sandbox
const a = await std();
let d = await doc(a.body.invoice.id);
ok('standard: waits (pending, clearance)', d.zatca.status === 'pending' && d.zatca.channel === 'clearance');
ok('standard: pdf refused while waiting', (await live.call('GET', `/api/invoices/${d.id}/pdf`)).status === 409);
await send();
d = await doc(d.id);
const ex1 = await ZatcaExchange.find({ invoiceId: d._id });
console.log('   clearance answer:', d.zatca.status, 'http', ex1.map((e) => e.httpStatus).join(','), 'cleared copy', !!d.zatca.clearedXml, 'warnings', (d.zatca.warnings || []).map((w) => w.code).join(','), 'errors', (d.zatca.errors || []).map((w) => w.code + ':' + w.original?.slice(0, 80)).join(' | '));
ok('standard: Cleared', d.zatca.status === 'cleared');
if (d.zatca.status === 'cleared') {
  ok('cleared XML stored as ZATCA returned it', !!d.zatca.clearedXml && d.zatca.clearedXml !== d.zatca.xml);
  ok('QR comes from the cleared document', !!d.zatca.clearedQr && d.zatca.clearedQr.length > 100);
  const res = await fetch(live.base + `/api/invoices/${d.id}/pdf`, { headers: { Authorization: `Bearer ${live.owner && (await import('../../src/utils/tokens.js')).signAuthToken(live.owner)}` } });
  const text = Buffer.from(await res.arrayBuffer()).toString('latin1');
  let emb = false;
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) { try { if (zlib.inflateSync(Buffer.from(m[1], 'latin1')).toString('utf8') === d.zatca.clearedXml) emb = true; } catch { /* */ } }
  ok('PDF is PDF/A-3 with the cleared XML embedded', res.status === 200 && /pdfaid:part>3|pdfaid:part="3"/.test(text) && emb);
  ok('sharing is allowed after clearance', (await live.call('POST', `/api/invoices/${d.id}/share`)).status === 200);
}

// 2. a rejected standard invoice (made to fail on purpose: wrong hash), then a corrected new one
const b = await std();
await Invoice.updateOne({ _id: b.body.invoice.id }, { $set: { 'zatca.hash': 'A'.repeat(43) + '=' } });
await send();
let r = await doc(b.body.invoice.id);
console.log('   rejection:', r.zatca.status, (r.zatca.errors || []).map((e) => e.code + ' -> ' + e.en).join(' | ').slice(0, 300));
ok('rejected standard: Rejected with a plain reason', r.zatca.status === 'rejected' && r.zatca.errors.length > 0 && !!r.zatca.errors[0].en);
ok('rejected: not shareable', (await live.call('GET', `/api/invoices/${r.id}/pdf`)).status === 409);
const fixed = await std({ correctionOf: r.id });
await send();
const f = await doc(fixed.body.invoice.id);
ok('corrected new invoice (new number/uuid, chained after the rejected one) is Cleared', f.zatca.status === 'cleared' && f.number !== r.number && f.uuid !== r.uuid && f.zatca.icv === r.zatca.icv + 1, `${f.zatca.status}`);

// 3. simplified: shown with QR in under 3 seconds and left for the job (nothing is sent after the reply);
//    standard: cleared before the reply comes back
S.configureSubmission({ autoKick: true });
const t0 = Date.now();
const s1 = await simp();
const took = Date.now() - t0;
ok('simplified: issued with QR in under 3 s', s1.status === 201 && !!s1.body.invoice.qr && took < 3000, `${took} ms`);
await new Promise((x) => setTimeout(x, 2500));
ok('simplified: still Pending after the reply (nothing is sent in the background)', (await doc(s1.body.invoice.id)).zatca.status === 'pending');
await send(); // the job
ok('simplified: the job reports it', (await doc(s1.body.invoice.id)).zatca.status === 'reported');
const s2 = await std();
ok('standard: Cleared inside the request (the reply already says so)', s2.status === 201 && s2.body.invoice.zatca.status === 'cleared', s2.body.invoice?.zatca?.status);
S.configureSubmission({ autoKick: false });

// 4. ZATCA off: 5 simplified invoices Pending; on again: all Reported in order, no duplicates
dev.setUnreachable(true);
const five = [];
for (let i = 0; i < 5; i += 1) five.push((await simp()).body.invoice.id);
await send();
ok('5 invoices show Pending while ZATCA is off', (await Promise.all(five.map(doc))).every((x) => x.zatca.status === 'pending'));
dev.setUnreachable(false);
await Invoice.updateMany({ _id: { $in: five } }, { $set: { 'zatca.nextAttemptAt': new Date(0) } });
await send();
const fd = await Promise.all(five.map(doc));
const exs = await ZatcaExchange.find({ invoiceId: { $in: five }, result: 'accepted' }).sort({ requestAt: 1 });
ok('all 5 become Reported', fd.every((x) => x.zatca.status === 'reported'));
ok('sent in order, once each', exs.length === 5 && exs.map((e) => String(e.invoiceId)).join() === five.join());

// 5. standard credit note cleared, simplified debit note reported, linked to originals
const cn = await live.call('POST', `/api/invoices/${a.body.invoice.id}/notes`, { docType: 'credit_note', reasonCode: '4', lines: [line({ unitPrice: 40 })] });
const dn = await live.call('POST', `/api/invoices/${s1.body.invoice.id}/notes`, { docType: 'debit_note', reasonCode: '3', lines: [line({ unitPrice: 10 })] });
ok('notes issued', cn.status === 201 && dn.status === 201, `${cn.status}/${dn.status} ${JSON.stringify(cn.body?.error || dn.body?.error || '')}`);
await send();
const c1 = await doc(cn.body.invoice.id);
const d1 = await doc(dn.body.invoice.id);
console.log('   credit note:', c1.zatca.status, (c1.zatca.errors || []).map((e) => e.original?.slice(0, 120)).join('|'), ' debit note:', d1.zatca.status, (d1.zatca.errors || []).map((e) => e.original?.slice(0, 120)).join('|'));
ok('standard credit note Cleared, linked to its original', c1.zatca.status === 'cleared' && String(c1.originalInvoiceId) === a.body.invoice.id);
ok('simplified debit note Reported, linked to its original', d1.zatca.status === 'reported' && String(d1.originalInvoiceId) === s1.body.invoice.id);

// 6. trial ended: already issued invoices still get reported
const late = await simp();
await Company.updateOne({ _id: live.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() - 86400000) } });
await send();
ok('after the trial ends, an issued invoice is still reported', (await doc(late.body.invoice.id)).zatca.status === 'reported');
await Company.updateOne({ _id: live.owner.companyId }, { $set: { trialEndsAt: new Date(Date.now() + 86400000 * 5) } });

// 7. 12 hours unreported: alert
dev.setUnreachable(true);
const slow = await simp();
dev.advanceClock(12);
await S.runZatcaJob();
const sd = await doc(slow.body.invoice.id);
ok('12 hours later: alert recorded', !!sd.zatca.overdueAlertedAt && (await AuditLog.countDocuments({ invoiceId: sd._id, action: 'zatca.overdue_alert' })) === 1);
dev.resetSwitches();

// 8. activity complete, nothing secret anywhere
const act = await live.call('GET', `/api/invoices/${a.body.invoice.id}/zatca-activity`);
ok('activity lists the exchange with times and status code', act.status === 200 && act.body.exchanges.length >= 1 && act.body.exchanges.every((e) => e.requestAt && e.responseAt && e.httpStatus));
const ob = await ZatcaOnboarding.findOne({ companyId: live.companyId }).select('+privateKeyEncrypted +productionSecretEncrypted +complianceSecretEncrypted');
const { decryptSecret } = await import('../../src/zatca/secretBox.js');
const pem = decryptSecret(ob.privateKeyEncrypted);
const needles = [pem.split('\n').find((l) => l.length > 40), 'PRIVATE KEY', decryptSecret(ob.productionSecretEncrypted), decryptSecret(ob.complianceSecretEncrypted), '123345'].filter(Boolean);
const dump = JSON.stringify({ x: await ZatcaExchange.find().lean(), a: await AuditLog.find().lean(), i: await Invoice.find().select('-zatca.xml -zatca.clearedXml').lean() });
const xmls = (await Invoice.find().select('zatca.xml zatca.clearedXml').lean()).map((i) => (i.zatca?.xml || '') + (i.zatca?.clearedXml || '')).join('');
ok('no private key, secret or OTP in exchanges, audit log, invoices or documents', needles.every((n) => !dump.includes(n) && !xmls.includes(n)));

await live.close();
console.log(bad ? `\n${bad} FAILED` : '\nALL PASSED');
process.exit(bad ? 1 : 0);
