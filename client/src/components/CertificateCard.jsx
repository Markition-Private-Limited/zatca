// The signing certificate on the ZATCA settings page: when it ends, how long is left, and (for the owner) the renewal.
// It only shows what the server says. The one-time code lives in this field until it is sent.
import { useState } from 'react';
import { api } from '../api/client.js';
import { Bi, BiLines, Message } from './Bilingual.jsx';
import { FieldError } from './RecordStates.jsx';
import { certificateChanged, daysLeftText, saudiDate, saudiDateTime } from './certificate.js';

export default function CertificateCard({ s, canManage, reload, refresh, openRenew = false }) {
  const c = s.certificate;
  const [open, setOpen] = useState(openRenew);
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldError, setFieldError] = useState('');
  const [done, setDone] = useState(false);
  if (!c) return null;

  const left = daysLeftText(c);
  const urgent = c.state === 'expired' || c.state === 'soon';
  const failure = s.renewal?.lastError;

  const renew = async () => {
    setBusy(true);
    setError('');
    setFieldError('');
    setDone(false);
    try {
      await api.zatcaRenew(otp);
      setOtp('');
      setDone(true);
      setOpen(false);
    } catch (err) {
      const f = err.data?.fields || {};
      if (f.otp) setFieldError(f.otp);
      else setError(err.message);
    } finally {
      setBusy(false);
      reload();
      refresh?.();
      certificateChanged();
    }
  };

  return (
    <div className="card cert-card" id="certificate">
      <div className="cert-head">
        <h3 style={{ margin: 0 }}><Bi en="Signing certificate" ar="شهادة التوقيع" /></h3>
        <span className={`cert-pill ${left.tone}`}><Bi en={left.en} ar={left.ar} /></span>
      </div>
      {c.expiresAt ? (
        <p className="cert-date">
          <span className="muted"><Bi en="Ends on" ar="تنتهي في" /></span>
          <strong dir="ltr">{saudiDateTime(c.expiresAt)}</strong>
          <span className="muted"><Bi en="(Saudi time)" ar="(بتوقيت السعودية)" /></span>
        </p>
      ) : (
        <div className="error" role="alert"><BiLines en="The certificate could not be read. Contact support." ar="تعذّرت قراءة الشهادة. تواصل مع الدعم." /></div>
      )}
      <p className="muted cert-kind">
        {c.kind === 'compliance'
          ? <BiLines en="Sandbox: documents are signed with the compliance certificate, so this is its end date." ar="البيئة التجريبية: تُوقَّع المستندات بشهادة الامتثال، لذلك هذا هو تاريخ انتهائها." />
          : <BiLines en="Documents are signed with your production certificate." ar="تُوقَّع المستندات بشهادة التشغيل الخاصة بك." />}
      </p>
      {s.renewal?.lastRenewedAt && (
        <p className="muted" style={{ margin: '4px 0' }}><Bi en="Last renewed:" ar="آخر تجديد:" /> <b>{saudiDate(s.renewal.lastRenewedAt)}</b></p>
      )}

      {c.state === 'expired' && (
        <div className="error" role="alert" style={{ marginTop: 10 }}>
          <BiLines en="The certificate has expired. New invoices and notes can’t be issued until you renew it." ar="انتهت صلاحية الشهادة. لا يمكن إصدار فواتير أو إشعارات جديدة حتى تجدّدها." />
        </div>
      )}
      {done && <div className="success" style={{ marginTop: 10 }}><BiLines en="The certificate was renewed. Invoicing carries on with the same numbers." ar="تم تجديد الشهادة. تستمر الفوترة بالترقيم نفسه." /></div>}
      {failure && !done && (
        <div className="error" role="alert" style={{ marginTop: 10 }}>
          <b><Bi en="The last renewal did not work." ar="لم ينجح آخر تجديد." /></b> <Message text={failure.message} />
          <div className="muted" style={{ marginTop: 4 }}><BiLines en="Your current certificate is still in use." ar="ما زالت شهادتك الحالية قيد الاستخدام." /></div>
        </div>
      )}

      {canManage && (
        <div className="cert-renew">
          {!open ? (
            <button type="button" className={urgent ? '' : 'secondary'} onClick={() => setOpen(true)}>
              {urgent ? <Bi en="Renew now" ar="جدّد الآن" /> : <Bi en="Renew certificate" ar="تجديد الشهادة" />}
            </button>
          ) : (
            <div className="zs-box">
              <h4><Bi en="Renew the certificate" ar="تجديد الشهادة" /></h4>
              <ol className="zs-list">
                <li><BiLines en="In ZATCA’s Fatoora portal, create a new one-time code (OTP) for this system." ar="في بوابة فاتورة، أنشئ رمزًا جديدًا لمرة واحدة (OTP) لهذا النظام." /></li>
                <li><BiLines en="Enter it here. We make a new key and request, send it to ZATCA, and store the new certificate." ar="أدخله هنا. ننشئ مفتاحًا وطلبًا جديدين ونرسلهما إلى الهيئة ونحفظ الشهادة الجديدة." /></li>
              </ol>
              <label className="zs-otp">
                <span><Bi en="One-time code" ar="الرمز لمرة واحدة" /></span>
                <input value={otp} onChange={(e) => setOtp(e.target.value)} autoComplete="off" spellCheck="false" dir="ltr" disabled={busy} className={fieldError ? 'invalid' : ''} />
                <FieldError text={fieldError} />
              </label>
              <p className="muted" style={{ margin: '6px 0 10px' }}>
                <BiLines en="Until the new certificate is in place you keep invoicing with the current one. Numbers, counters and history carry on unchanged." ar="إلى أن تصبح الشهادة الجديدة جاهزة تستمر في الفوترة بالشهادة الحالية. الأرقام والعدّادات والسجل تستمر دون تغيير." />
              </p>
              {error && <div className="error" role="alert"><Message text={error} /></div>}
              <button type="button" disabled={busy || !otp.trim()} onClick={renew}>
                {busy ? <Bi en="Please wait…" ar="يرجى الانتظار…" /> : <Bi en="Renew certificate" ar="تجديد الشهادة" />}
              </button>
              <button type="button" className="secondary" style={{ marginInlineStart: 8 }} disabled={busy} onClick={() => { setOpen(false); setError(''); }}>
                <Bi en="Cancel" ar="إلغاء" />
              </button>
            </div>
          )}
        </div>
      )}
      {!canManage && urgent && <p className="muted" style={{ marginTop: 10 }}><BiLines en="Ask your workspace owner to renew it." ar="اطلب من مالك مساحة العمل تجديدها." /></p>}
    </div>
  );
}
