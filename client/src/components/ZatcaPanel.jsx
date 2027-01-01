// What ZATCA has said about one Phase 2 document.
//   ZatcaStatusCard: ONE card at the top of the invoice page: the status in plain words, when, a one-line summary,
//   and every warning or error listed once (plain explanation first, ZATCA's own words in small text under it).
//   Notes that only come from ZATCA's test environment sit in a collapsed "Sandbox notes" line.
//   ZatcaActivity: at the bottom of the page, for the owner: every exchange with ZATCA, one row each.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLoad } from '../data/useLoad.js';
import { api } from '../api/client.js';
import { riyadhDate } from '../data/invoiceFormat.js';
import { Bi, BiLines } from './Bilingual.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const RESULT = {
  accepted: { en: 'Accepted', ar: 'مقبول' },
  duplicate: { en: 'Already received, accepted', ar: 'مستلم مسبقًا، مقبول' },
  rejected: { en: 'Rejected', ar: 'مرفوض' },
  retry: { en: 'No answer, will retry', ar: 'لا يوجد رد، ستتم إعادة المحاولة' },
  credentials: { en: 'Connection not accepted, will retry', ar: 'لم يُقبل الربط، ستتم إعادة المحاولة' },
  use_reporting: { en: 'Clearance is off, sent through reporting', ar: 'التصريح متوقف، أُرسل عبر الإبلاغ' },
  simulated_down: { en: 'Test: ZATCA pretended unreachable', ar: 'اختبار: تم افتراض تعذر الوصول إلى الهيئة' },
};

const STATUS = {
  reported: { key: 'ok', en: 'Reported', ar: 'تم الإبلاغ' },
  cleared: { key: 'ok', en: 'Cleared', ar: 'تم التصريح' },
  pending: { key: 'wait', en: 'Pending', ar: 'قيد الانتظار' },
  rejected: { key: 'bad', en: 'Rejected', ar: 'مرفوضة' },
};

// ZATCA's notes that only come from its test environment (the sandbox): the server marks them (older records by their id)
const isSandboxNote = (m) => m.sandbox === true || m.id === 'cert-issuer-warning' || m.id === 'signing-cert-warning';

// counts, in both languages
const warningsText = (n) => ({ en: n === 1 ? '1 warning' : `${n} warnings`, ar: n === 1 ? 'تحذير واحد' : n === 2 ? 'تحذيرين' : n <= 10 ? `${n} تحذيرات` : `${n} تحذيرًا` });
const errorsText = (n) => ({ en: n === 1 ? '1 error' : `${n} errors`, ar: n === 1 ? 'خطأ واحد' : n === 2 ? 'خطأين' : n <= 10 ? `${n} أخطاء` : `${n} خطأً` });

// one message: the plain explanation, what to do, and ZATCA's own words in small text
function Message({ m }) {
  return (
    <li className={m.type === 'WARNING' ? 'is-warning' : m.who === 'info' ? 'is-info' : 'is-error'}>
      <div className="zst-msg-main"><BiLines en={m.en} ar={m.ar} /></div>
      {m.fieldEn && <p className="zst-fix"><b><Bi en="What to do:" ar="المطلوب:" /></b> <BiLines en={m.fieldEn} ar={m.fieldAr} /></p>}
      {m.original && (
        <p className="zst-original">
          <Bi en="ZATCA said:" ar="رسالة الهيئة:" /> <bdi dir="ltr">{m.code ? `${m.code} · ` : ''}{m.original}</bdi>
        </p>
      )}
    </li>
  );
}

export function ZatcaMessages({ items }) {
  if (!items?.length) return null;
  return <ul className="zst-messages">{items.map((m, i) => <Message key={i} m={m} />)}</ul>;
}

export function ZatcaStatusCard({ inv, canCorrect, onCorrect }) {
  const { user } = useAuth();
  const isOwner = user?.role === 'owner';
  const z = inv.zatca;
  if (!z || inv.status !== 'issued') return null;
  const st = STATUS[z.status] || STATUS.pending;
  const clearance = z.channel === 'clearance';
  const done = z.status === 'reported' || z.status === 'cleared';
  const next = z.nextAttemptAt ? riyadhDate(z.nextAttemptAt, true) : '';

  const all = done ? z.warnings || [] : z.status === 'rejected' ? [...(z.errors || []), ...(z.warnings || [])] : [];
  const notes = all.filter(isSandboxNote);
  const real = all.filter((m) => !isSandboxNote(m));

  // when it happened
  const whenAt = done ? z.submittedAt : z.lastAttemptAt || z.signedAt;
  const whenLabel = done
    ? z.status === 'cleared' ? { en: 'Cleared', ar: 'تم التصريح' } : { en: 'Reported', ar: 'تم الإبلاغ' }
    : z.status === 'rejected' ? { en: 'Rejected', ar: 'رُفضت' }
    : z.lastAttemptAt ? { en: 'Last tried', ar: 'آخر محاولة' } : { en: 'Issued', ar: 'صدرت' };

  // the one-line summary
  let summary;
  if (done) {
    const w = warningsText(real.length);
    const base = z.status === 'cleared' ? { en: 'Accepted and stamped by ZATCA', ar: 'مقبولة ومختومة من الهيئة' } : { en: 'Accepted by ZATCA', ar: 'مقبولة من الهيئة' };
    summary = real.length ? { en: `${base.en} with ${w.en}`, ar: `${base.ar} مع ${w.ar}` } : base;
  } else if (z.status === 'rejected') {
    const e = errorsText(real.filter((m) => m.type !== 'WARNING').length || 1);
    summary = { en: `Not accepted by ZATCA: ${e.en}`, ar: `لم تقبلها الهيئة: ${e.ar}` };
  } else {
    summary = clearance
      ? { en: 'Waiting for ZATCA to clear it', ar: 'بانتظار تصريح الهيئة' }
      : { en: 'Waiting to be reported to ZATCA (within 24 hours of issue)', ar: 'بانتظار الإبلاغ إلى الهيئة (خلال 24 ساعة من الإصدار)' };
  }

  return (
    <section className={`card zst zst-${st.key}`} aria-label="ZATCA status" role={z.status === 'rejected' ? 'alert' : 'status'}>
      <div className="zst-head">
        <h2 className="zst-title"><Bi en="ZATCA" ar="هيئة الزكاة" /></h2>
        <span className="zst-word"><Bi en={st.en} ar={st.ar} /></span>
        {whenAt && <span className="zst-when"><Bi en={whenLabel.en} ar={whenLabel.ar} /> <bdi dir="ltr">{riyadhDate(whenAt, true)}</bdi></span>}
      </div>
      <p className="zst-summary"><BiLines en={summary.en} ar={summary.ar} /></p>

      {z.status === 'pending' && (
        <>
          <p className="zst-line">
            {clearance
              ? <BiLines en="Download, print, email, link and WhatsApp sharing are switched off until ZATCA clears this invoice." ar="التنزيل والطباعة والبريد والرابط والواتساب متوقفة حتى تصرّح الهيئة بهذه الفاتورة." />
              : <BiLines en="This invoice can be given to the customer now. It is reported to ZATCA in the background." ar="يمكن تسليم هذه الفاتورة للعميل الآن. يتم إبلاغ الهيئة بها في الخلفية." />}
          </p>
          {z.attempts > 0 && (
            <p className="zst-line muted"><BiLines en={`ZATCA has not accepted it yet (tries so far: ${z.attempts}).${next ? ` Next try: ${next}.` : ''}`} ar={`لم تقبلها الهيئة بعد (المحاولات حتى الآن: ${z.attempts}).${next ? ` المحاولة التالية: ${next}.` : ''}`} /></p>
          )}
          {z.overdue && <p className="zst-line"><b><BiLines en="It is still not reported 12 hours after it was issued. Support has been told." ar="لا تزال غير مُبلَّغ عنها بعد 12 ساعة من إصدارها. تم إبلاغ الدعم." /></b></p>}
        </>
      )}
      {z.status === 'cleared' && z.clearedCopyMissing && (
        <p className="zst-line muted"><BiLines en="ZATCA already had this invoice, so it did not send its stamped copy back. The PDF uses our signed copy." ar="كانت الفاتورة لدى الهيئة مسبقًا، لذلك لم ترسل نسختها المختومة. يستخدم ملف PDF نسختنا الموقعة." /></p>
      )}
      {z.status === 'reported' && z.duplicateAccepted && (
        <p className="zst-line muted"><BiLines en="ZATCA already had this document, so it was recorded as accepted." ar="كان المستند لدى الهيئة مسبقًا، لذلك سُجّل كمقبول." /></p>
      )}
      {z.status === 'rejected' && (
        <p className="zst-line"><BiLines en="This document cannot be downloaded, printed, emailed or shared, and it cannot be changed or deleted. It stays in your records as rejected." ar="لا يمكن تنزيل هذا المستند أو طباعته أو إرساله بالبريد أو مشاركته، ولا يمكن تعديله أو حذفه. يبقى في سجلاتك كمرفوض." /></p>
      )}

      {real.length > 0 && <ZatcaMessages items={real} />}
      {real.some((m) => m.id === 'cert-expired') && (
        <p className="zst-line zst-correct">
          {isOwner
            ? <Link to="/zatca-settings?renew=1" className="button-link"><Bi en="Renew now" ar="جدّد الآن" /></Link>
            : <span className="muted"><Bi en="Ask your workspace owner to renew the certificate." ar="اطلب من مالك مساحة العمل تجديد الشهادة." /></span>}{' '}
          <span className="muted"><Bi en="After renewing, create a corrected document." ar="بعد التجديد، أنشئ مستندًا مصححًا." /></span>
        </p>
      )}

      {notes.length > 0 && (
        <details className="zst-notes">
          <summary><Bi en={`Sandbox notes (${notes.length})`} ar={`ملاحظات البيئة التجريبية (${notes.length})`} /></summary>
          <p className="zst-line muted"><BiLines en="These come from ZATCA’s test environment. They are expected there and are not problems." ar="تأتي هذه الملاحظات من بيئة الهيئة التجريبية. هي متوقعة هناك وليست مشاكل." /></p>
          <ZatcaMessages items={notes} />
        </details>
      )}

      {z.status === 'rejected' && (
        inv.correctedByNumber ? (
          <p className="zst-line"><Bi en="Corrected by" ar="تم تصحيحه بالمستند" /> <Link to={`/invoices/${inv.correctedById}`}>{inv.correctedByNumber}</Link></p>
        ) : (
          canCorrect && (
            <p className="zst-line zst-correct">
              <button type="button" className="primary" onClick={onCorrect}>
                <Bi en={inv.docType === 'invoice' ? 'Create corrected invoice' : 'Create corrected note'} ar={inv.docType === 'invoice' ? 'إنشاء فاتورة مصححة' : 'إنشاء إشعار مصحح'} />
              </button>{' '}
              <span className="muted"><Bi en="A brand-new document with new numbers, filled in from this one." ar="مستند جديد بأرقام جديدة، معبأ من هذا المستند." /></span>
            </p>
          )
        )
      )}
      {inv.correctionOf && (
        <p className="zst-line muted"><Bi en="This corrects" ar="هذا تصحيح للمستند" /> <Link to={`/invoices/${inv.correctionOf}`}>{inv.correctionOfNumber}</Link></p>
      )}
    </section>
  );
}

// ---- activity (the owner sees every exchange with ZATCA)

function Row({ e, sameAsCard }) {
  const [open, setOpen] = useState(false); // collapsed by default
  const result = RESULT[e.result] || { en: e.result, ar: e.result };
  const id = `zact-${e.id}`;
  return (
    <>
      <tr className={open ? 'is-open' : ''}>
        <td className="zact-n" data-col="n">
          <button type="button" className="zact-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
            <span className="zact-chev" aria-hidden="true">›</span>
            <span className="zact-num">{e.attempt}</span>
            <span className="zact-toggle-text"><Bi en={open ? 'Hide messages' : 'Show messages'} ar={open ? 'إخفاء الرسائل' : 'عرض الرسائل'} /></span>
          </button>
        </td>
        <td><span className="zact-lbl"><Bi en="Sent" ar="أُرسل" /></span><bdi dir="ltr">{riyadhDate(e.requestAt, true)}</bdi></td>
        <td><span className="zact-lbl"><Bi en="Answered" ar="وصل الرد" /></span>{e.responseAt ? <bdi dir="ltr">{riyadhDate(e.responseAt, true)}</bdi> : '—'}</td>
        <td className="zact-result"><span className="zact-lbl"><Bi en="Result" ar="النتيجة" /></span><Bi {...result} /></td>
        <td className="num"><span className="zact-lbl"><Bi en="Status code" ar="رمز الحالة" /></span>{e.httpStatus || '—'}</td>
      </tr>
      {open && (
        <tr className="zact-detail" id={id}>
          <td colSpan={5}>
            {e.note && <p className="zst-line muted">{e.note}</p>}
            {sameAsCard
              ? <p className="zst-line muted"><BiLines en="These are the messages shown in the ZATCA card above." ar="هذه هي الرسائل الظاهرة في بطاقة الهيئة أعلاه." /></p>
              : e.messages?.length
                ? <ZatcaMessages items={e.messages} />
                : !e.note && <p className="zst-line muted"><Bi en="No messages from ZATCA for this attempt." ar="لا توجد رسائل من الهيئة لهذه المحاولة." /></p>}
          </td>
        </tr>
      )}
    </>
  );
}

export function ZatcaActivity({ inv }) {
  const z = inv.zatca;
  const load = useLoad(() => api.getZatcaActivity(inv.id), [inv.id, z?.status, z?.attempts]);
  if (!z || inv.status !== 'issued') return null;
  const exchanges = load.status === 'ready' ? load.data.exchanges : [];
  // the attempt that gave the answer the card above already shows
  const decided = ['reported', 'cleared', 'rejected'].includes(z.status) ? [...exchanges].reverse().find((e) => ['accepted', 'duplicate', 'rejected'].includes(e.result))?.id : null;
  return (
    <section className="card doc-card zact" aria-label="ZATCA activity">
      <h2><Bi en="ZATCA activity" ar="نشاط الهيئة" /></h2>
      {load.status === 'loading' && <p className="muted"><Bi en="Loading…" ar="جارٍ التحميل…" /></p>}
      {load.status === 'error' && <p className="muted"><Bi en="Could not load the activity." ar="تعذر تحميل النشاط." /></p>}
      {load.status === 'ready' && exchanges.length === 0 && <p className="muted"><Bi en="Nothing has been sent to ZATCA yet." ar="لم يُرسل أي شيء إلى الهيئة بعد." /></p>}
      {exchanges.length > 0 && (
        <table className="zact-table">
          <thead>
            <tr>
              <th>#</th>
              <th><Bi en="Sent" ar="أُرسل" /></th>
              <th><Bi en="Answered" ar="وصل الرد" /></th>
              <th><Bi en="Result" ar="النتيجة" /></th>
              <th className="num"><Bi en="Status code" ar="رمز الحالة" /></th>
            </tr>
          </thead>
          <tbody>
            {exchanges.map((e) => <Row key={e.id} e={e} sameAsCard={e.id === decided && (e.messages?.length || 0) > 0} />)}
          </tbody>
        </table>
      )}
    </section>
  );
}

// the old single entry point: status card only (the activity now sits at the bottom of the page)
export default ZatcaStatusCard;
