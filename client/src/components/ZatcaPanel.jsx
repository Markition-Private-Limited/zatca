// What ZATCA has said about one Phase 2 document: where it stands, why it was rejected (in plain words, with the
// field to fix), any warnings, and (for the owner) every exchange with ZATCA.
import { useLoad } from '../data/useLoad.js';
import { api } from '../api/client.js';
import { riyadhDate } from '../data/invoiceFormat.js';
import { Bi, BiLines } from './Bilingual.jsx';
import { Link } from 'react-router-dom';

const RESULT = {
  accepted: { en: 'Accepted', ar: 'مقبول' },
  duplicate: { en: 'Already received, accepted', ar: 'مستلم مسبقًا، مقبول' },
  rejected: { en: 'Rejected', ar: 'مرفوض' },
  retry: { en: 'No answer, will retry', ar: 'لا يوجد رد، ستتم إعادة المحاولة' },
  credentials: { en: 'Connection not accepted, will retry', ar: 'لم يُقبل الربط، ستتم إعادة المحاولة' },
  use_reporting: { en: 'Clearance is off, sent through reporting', ar: 'التصريح متوقف، أُرسل عبر الإبلاغ' },
  simulated_down: { en: 'Test: ZATCA pretended unreachable', ar: 'اختبار: تم افتراض تعذر الوصول إلى الهيئة' },
};
const CHANNEL = { clearance: { en: 'Clearance', ar: 'التصريح' }, reporting: { en: 'Reporting', ar: 'الإبلاغ' } };

export function ZatcaMessages({ items }) {
  if (!items?.length) return null;
  return (
    <ul className="zatca-messages">
      {items.map((m, i) => (
        <li key={i} className={m.type === 'WARNING' ? 'is-warning' : m.who === 'info' ? 'is-info' : 'is-error'}>
          <BiLines en={m.en} ar={m.ar} />
          {m.fieldEn && <p className="zatca-fix"><b><Bi en="What to do:" ar="المطلوب:" /></b> <BiLines en={m.fieldEn} ar={m.fieldAr} /></p>}
          {m.original && (
            <p className="zatca-original muted">
              <Bi en="ZATCA said:" ar="رسالة الهيئة:" /> <bdi dir="ltr">{m.code ? `${m.code} · ` : ''}{m.original}</bdi>
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}

function Activity({ inv }) {
  const load = useLoad(() => api.getZatcaActivity(inv.id), [inv.id, inv.zatca.status, inv.zatca.attempts]);
  return (
    <section className="card items-card zatca-activity" aria-label="ZATCA activity">
      <h2><Bi en="ZATCA activity" ar="نشاط الهيئة" /></h2>
      {load.status === 'loading' && <p className="muted"><Bi en="Loading…" ar="جارٍ التحميل…" /></p>}
      {load.status === 'error' && <p className="muted"><Bi en="Could not load the activity." ar="تعذر تحميل النشاط." /></p>}
      {load.status === 'ready' && load.data.exchanges.length === 0 && <p className="muted"><Bi en="Nothing has been sent to ZATCA yet." ar="لم يُرسل أي شيء إلى الهيئة بعد." /></p>}
      {load.status === 'ready' && load.data.exchanges.length > 0 && (
        <div className="items-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th><Bi en="Sent" ar="أُرسل" /></th>
                <th><Bi en="Answered" ar="وصل الرد" /></th>
                <th><Bi en="Channel" ar="القناة" /></th>
                <th className="num"><Bi en="Status code" ar="رمز الحالة" /></th>
                <th><Bi en="Result" ar="النتيجة" /></th>
                <th><Bi en="ZATCA’s messages" ar="رسائل الهيئة" /></th>
              </tr>
            </thead>
            <tbody>
              {load.data.exchanges.map((e) => (
                <tr key={e.id}>
                  <td className="muted">{e.attempt}</td>
                  <td>{riyadhDate(e.requestAt, true)}</td>
                  <td>{e.responseAt ? riyadhDate(e.responseAt, true) : '—'}</td>
                  <td><Bi {...CHANNEL[e.channel]} /></td>
                  <td className="num">{e.httpStatus || '—'}</td>
                  <td><Bi {...(RESULT[e.result] || { en: e.result, ar: e.result })} />{e.note && <span className="sub">{e.note}</span>}</td>
                  <td><ZatcaMessages items={e.messages} />{!e.messages.length && '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default function ZatcaPanel({ inv, isOwner, canCorrect, onCorrect }) {
  const z = inv.zatca;
  if (!z || inv.status !== 'issued') return null;
  const clearance = z.channel === 'clearance';
  const next = z.nextAttemptAt ? riyadhDate(z.nextAttemptAt, true) : '';
  return (
    <>
      {z.status === 'pending' && (
        <div className={`zatca-banner ${z.overdue ? 'is-bad' : 'is-wait'}`} role="status">
          <strong>
            {clearance
              ? <Bi en="Waiting for ZATCA clearance" ar="بانتظار تصريح الهيئة" />
              : <Bi en="Waiting to be reported to ZATCA" ar="بانتظار الإبلاغ إلى الهيئة" />}
          </strong>
          <p>
            {clearance
              ? <BiLines en="Download, print, email, link and WhatsApp sharing are switched off until ZATCA clears this invoice." ar="التنزيل والطباعة والبريد والرابط والواتساب متوقفة حتى تصرّح الهيئة بهذه الفاتورة." />
              : <BiLines en="This invoice can be given to the customer now. It is being reported to ZATCA in the background, and must be reported within 24 hours of issue." ar="يمكن تسليم هذه الفاتورة للعميل الآن. يجري إبلاغ الهيئة بها في الخلفية، ويجب إبلاغها خلال 24 ساعة من الإصدار." />}
          </p>
          {z.attempts > 0 && (
            <p className="muted"><BiLines en={`ZATCA has not accepted it yet (tries so far: ${z.attempts}).${next ? ` Next try: ${next}.` : ''}`} ar={`لم تقبلها الهيئة بعد (المحاولات حتى الآن: ${z.attempts}).${next ? ` المحاولة القادمة: ${next}.` : ''}`} /></p>
          )}
          {z.overdue && <p><b><BiLines en="It is still not reported 12 hours after it was issued. Support has been told." ar="لا تزال غير مُبلَّغ عنها بعد 12 ساعة من إصدارها. تم إبلاغ الدعم." /></b></p>}
        </div>
      )}
      {z.status === 'cleared' && (
        <div className="zatca-banner is-ok" role="status">
          <strong><Bi en="Cleared by ZATCA" ar="تم التصريح من الهيئة" /></strong>
          {z.clearedCopyMissing && <p className="muted"><BiLines en="ZATCA already had this invoice, so it did not send its stamped copy back. The PDF uses our signed copy." ar="كانت الفاتورة لدى الهيئة مسبقًا ولم ترسل نسختها المختومة. يستخدم ملف PDF نسختنا الموقّعة." /></p>}
        </div>
      )}
      {z.status === 'reported' && (
        <div className="zatca-banner is-ok" role="status">
          <strong><Bi en="Reported to ZATCA" ar="تم الإبلاغ إلى الهيئة" /></strong>
          {z.duplicateAccepted && <p className="muted"><BiLines en="ZATCA already had this document, so it was recorded as accepted." ar="كان المستند لدى الهيئة مسبقًا، لذلك سُجّل كمقبول." /></p>}
        </div>
      )}
      {z.status === 'rejected' && (
        <div className="zatca-banner is-bad" role="alert">
          <strong><Bi en="Rejected by ZATCA" ar="مرفوضة من الهيئة" /></strong>
          <p><BiLines en="This document cannot be downloaded, printed, emailed or shared, and it cannot be changed or deleted. It stays in your records as rejected." ar="لا يمكن تنزيل هذا المستند أو طباعته أو إرساله أو مشاركته، ولا يمكن تعديله أو حذفه. يبقى في سجلاتك كمستند مرفوض." /></p>
          <ZatcaMessages items={z.errors} />
          {inv.correctedByNumber ? (
            <p><Bi en="Corrected by" ar="تم تصحيحه بالمستند" /> <Link to={`/invoices/${inv.correctedById}`}>{inv.correctedByNumber}</Link></p>
          ) : (
            canCorrect && (
              <p>
                <button type="button" className="primary" onClick={onCorrect}>
                  <Bi en={inv.docType === 'invoice' ? 'Create corrected invoice' : 'Create corrected note'} ar={inv.docType === 'invoice' ? 'إنشاء فاتورة مصححة' : 'إنشاء إشعار مصحح'} />
                </button>{' '}
                <span className="muted"><Bi en="A brand-new document with new numbers, filled in from this one." ar="مستند جديد بأرقام جديدة، معبأ من هذا المستند." /></span>
              </p>
            )
          )}
        </div>
      )}
      {inv.correctionOf && (
        <p className="muted"><Bi en="This corrects" ar="هذا تصحيح للمستند" /> <Link to={`/invoices/${inv.correctionOf}`}>{inv.correctionOfNumber}</Link></p>
      )}
      {['cleared', 'reported'].includes(z.status) && z.warnings?.length > 0 && (
        <div className="zatca-banner is-warn">
          <strong><Bi en="Accepted with warnings" ar="مقبولة مع تحذيرات" /></strong>
          <ZatcaMessages items={z.warnings} />
        </div>
      )}
      {isOwner && <Activity inv={inv} />}
    </>
  );
}
