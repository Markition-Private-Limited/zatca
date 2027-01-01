// The signing certificate on the ZATCA settings page: when it ends, how long is left, and (for the owner) the renewal.
// It only shows what the server says. The one-time code lives in this field until it is sent.
import { useState } from 'react';
import { api } from '../api/client.js';
import { Bi, BiLines, Message } from './Bilingual.jsx';
import { FieldError } from './RecordStates.jsx';
import { certificateChanged, daysLeftText, lifePassed, saudiDate, saudiTime } from './certificate.js';
import { IconShield } from './icons.jsx';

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

  const pct = lifePassed(c);

  return (
    <div className={`card cert-card ${c.state}`} id="certificate">
      <div className="cert-head">
        <span className="cert-icon"><IconShield /></span>
        <h3><Bi en="Signing certificate" ar="شهادة التوقيع" /></h3>
        <span className={`cert-pill ${left.tone}`}><Bi en={left.en} ar={left.ar} /></span>
      </div>

      {c.expiresAt ? (
        <div className="cert-main">
          <div className="cert-when">
            <span className="cert-label"><Bi en="Ends on" ar="تنتهي في" /></span>
            <strong className="cert-big" dir="ltr">{saudiDate(c.expiresAt)}</strong>
            <span className="muted" dir="ltr">{saudiTime(c.expiresAt)} · <Bi en="Saudi time" ar="بتوقيت السعودية" /></span>
          </div>
          <div className="cert-life">
            <div className={`cert-bar ${left.tone}`} role="img" aria-label={`${Math.round(100 - pct)}%`}><span style={{ width: `${100 - pct}%` }} /></div>
            <div className="cert-bar-labels muted" dir="ltr">
              <span>{c.startsAt ? saudiDate(c.startsAt) : ''}</span>
              <span>{saudiDate(c.expiresAt)}</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="error" role="alert"><BiLines en="The certificate could not be read. Contact support." ar="تعذّرت قراءة الشهادة. تواصل مع الدعم." /></div>
      )}

      <dl className="cert-facts">
        <div>
          <dt><Bi en="Signed with" ar="يُوقَّع بـ" /></dt>
          <dd>
            {c.kind === 'compliance'
              ? <Bi en="Compliance certificate (sandbox)" ar="شهادة الامتثال (البيئة التجريبية)" />
              : <Bi en="Production certificate" ar="شهادة التشغيل" />}
          </dd>
        </div>
        <div>
          <dt><Bi en="Last renewed" ar="آخر تجديد" /></dt>
          <dd dir="ltr">{s.renewal?.lastRenewedAt ? saudiDate(s.renewal.lastRenewedAt) : <span className="muted">—</span>}</dd>
        </div>
      </dl>

      {c.state === 'expired' && (
        <div className="error" role="alert">
          <BiLines en="The certificate has expired. New invoices and notes can’t be issued until you renew it." ar="انتهت صلاحية الشهادة. لا يمكن إصدار فواتير أو إشعارات جديدة حتى تجدّدها." />
        </div>
      )}
      {done && (
        <div className="success cert-done" role="status">
          <BiLines en="Renewed. Invoicing carries on with the same numbers." ar="تم التجديد. تستمر الفوترة بالترقيم نفسه." />
          <button type="button" className="link-button" onClick={() => setDone(false)}><Bi en="Dismiss" ar="إخفاء" /></button>
        </div>
      )}
      {failure && !done && (
        <div className="error" role="alert">
          <b><Bi en="The last renewal did not work." ar="لم ينجح آخر تجديد." /></b> <Message text={failure.message} />
          <div className="muted" style={{ marginTop: 4 }}><BiLines en="Your current certificate is still in use." ar="ما زالت شهادتك الحالية قيد الاستخدام." /></div>
        </div>
      )}

      {canManage && (
        <div className="cert-renew">
          {!open ? (
            <div className="cert-actions">
              <span className="muted"><BiLines en="Renew before it ends. Invoicing is not interrupted." ar="جدّدها قبل انتهائها. لا تتوقف الفوترة." /></span>
              <button type="button" className={urgent ? '' : 'secondary'} onClick={() => setOpen(true)}>
                {urgent ? <Bi en="Renew now" ar="جدّد الآن" /> : <Bi en="Renew certificate" ar="تجديد الشهادة" />}
              </button>
            </div>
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
              <p className="muted cert-note">
                <BiLines en="Until the new certificate is in place you keep invoicing with the current one. Numbers, counters and history carry on unchanged." ar="إلى أن تصبح الشهادة الجديدة جاهزة تستمر في الفوترة بالشهادة الحالية. الأرقام والعدّادات والسجل تستمر دون تغيير." />
              </p>
              {error && <div className="error" role="alert"><Message text={error} /></div>}
              <div className="cert-buttons">
                <button type="button" disabled={busy || !otp.trim()} onClick={renew}>
                  {busy ? <Bi en="Please wait…" ar="يرجى الانتظار…" /> : <Bi en="Renew certificate" ar="تجديد الشهادة" />}
                </button>
                <button type="button" className="secondary" disabled={busy} onClick={() => { setOpen(false); setError(''); }}>
                  <Bi en="Cancel" ar="إلغاء" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
      {!canManage && urgent && <p className="muted" style={{ marginTop: 10 }}><BiLines en="Ask your workspace owner to renew it." ar="اطلب من مالك مساحة العمل تجديدها." /></p>}
    </div>
  );
}
