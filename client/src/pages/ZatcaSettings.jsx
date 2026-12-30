// ZATCA settings: the phase and connection status, and (for the owner) the guided Phase 2 setup.
// The page only shows what the server says. It never holds a key, a certificate or a secret, and the one-time
// code lives only in this page's field until it is sent.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api/client.js';
import { useLoad } from '../data/useLoad.js';
import { Bi, BiLines, Message, PageTitle } from '../components/Bilingual.jsx';
import { ErrorState, FieldError, LoadingState } from '../components/RecordStates.jsx';

const FATOORA_PORTAL = 'https://fatoora.zatca.gov.sa/';

const TEST_NAMES = {
  standard_invoice: { en: 'Standard invoice', ar: 'فاتورة ضريبية' },
  standard_credit_note: { en: 'Standard credit note', ar: 'إشعار دائن للفاتورة الضريبية' },
  standard_debit_note: { en: 'Standard debit note', ar: 'إشعار مدين للفاتورة الضريبية' },
  simplified_invoice: { en: 'Simplified invoice', ar: 'فاتورة ضريبية مبسطة' },
  simplified_credit_note: { en: 'Simplified credit note', ar: 'إشعار دائن للفاتورة المبسطة' },
  simplified_debit_note: { en: 'Simplified debit note', ar: 'إشعار مدين للفاتورة المبسطة' },
};

const STEPS = [
  { en: 'Get a code', ar: 'الحصول على الرمز' },
  { en: 'Compliance certificate', ar: 'شهادة الامتثال' },
  { en: 'Test documents', ar: 'مستندات الاختبار' },
  { en: 'Connect', ar: 'الربط' },
];

function Steps({ current }) {
  return (
    <ol className="zs-steps">
      {STEPS.map((s, i) => (
        <li key={s.en} className={i + 1 < current ? 'done' : i + 1 === current ? 'now' : ''}>
          <span className="zs-num">{i + 1 < current ? '✓' : i + 1}</span>
          <span><Bi en={s.en} ar={s.ar} /></span>
        </li>
      ))}
    </ol>
  );
}

function Tests({ tests }) {
  if (!tests?.length) return null;
  return (
    <ul className="zs-tests">
      {tests.map((t) => (
        <li key={t.key} className={t.status}>
          <span className="zs-mark" aria-hidden="true">{t.status === 'passed' ? '✓' : t.status === 'failed' ? '✕' : '•'}</span>
          <span style={{ flex: 1 }}>
            <strong><Bi en={TEST_NAMES[t.key]?.en || t.key} ar={TEST_NAMES[t.key]?.ar || t.key} /></strong>
            {t.message && <small className="zs-reason">{t.message}</small>}
          </span>
          <span className="badge">
            {t.status === 'passed' ? <Bi en="Passed" ar="نجح" /> : t.status === 'failed' ? <Bi en="Failed" ar="فشل" /> : <Bi en="Waiting" ar="بالانتظار" />}
          </span>
        </li>
      ))}
    </ul>
  );
}

function Wizard({ s, reload }) {
  const { refresh } = useAuth();
  const [otp, setOtp] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fieldError, setFieldError] = useState('');

  const run = async (fn) => {
    setBusy(true);
    setError(null);
    setFieldError('');
    try {
      await fn();
      setOtp('');
    } catch (err) {
      if (err.data?.fields?.otp) setFieldError(err.data.fields.otp);
      else setError(err.message);
    } finally {
      setBusy(false);
      reload();
      refresh(); // the reminder banner follows the setup
    }
  };

  if (!s.profileComplete) {
    return (
      <div className="zs-box">
        <p><BiLines en="Complete your company details first (legal names, VAT number, CR number and address)." ar="أكمل بيانات الشركة أولًا (الاسم القانوني، الرقم الضريبي، السجل التجاري والعنوان)." /></p>
        <Link to="/company-setup" className="button-link"><Bi en="Go to Company settings" ar="الانتقال إلى إعدادات الشركة" /></Link>
      </div>
    );
  }

  const step = s.status === 'failed' || s.status === 'not_started' || s.status === 'awaiting_otp' ? 1 : s.step;
  return (
    <div>
      <Steps current={step} />
      {s.status === 'failed' && (
        <div className="error" role="alert"><Message text={s.lastError?.message || 'The setup failed.'} /></div>
      )}

      {step === 1 && (
        <div className="zs-box">
          <h4><Bi en="Step 1 · Get a one-time code" ar="الخطوة 1 · الحصول على رمز لمرة واحدة" /></h4>
          <ol className="zs-list">
            <li><BiLines en={<>Sign in to the <a href={FATOORA_PORTAL} target="_blank" rel="noreferrer">ZATCA Fatoora portal</a> with your company account.</>} ar={<>سجّل الدخول إلى <a href={FATOORA_PORTAL} target="_blank" rel="noreferrer">بوابة فاتورة</a> بحساب شركتك.</>} /></li>
            <li><BiLines en="Create a new one-time code (OTP) for this system." ar="أنشئ رمزًا جديدًا لمرة واحدة (OTP) لهذا النظام." /></li>
            <li><BiLines en="Enter it below. A code stops working 1 hour after it is created." ar="أدخله أدناه. يتوقف الرمز عن العمل بعد ساعة واحدة من إنشائه." /></li>
          </ol>
          <label className="zs-otp">
            <span><Bi en="One-time code" ar="الرمز لمرة واحدة" /></span>
            <input value={otp} onChange={(e) => setOtp(e.target.value)} autoComplete="off" spellCheck="false" dir="ltr" disabled={busy} className={fieldError ? 'invalid' : ''} />
            <FieldError text={fieldError} />
          </label>
          <button type="button" disabled={busy} onClick={() => run(() => api.zatcaOtp(otp))}>
            {busy ? <Bi en="Please wait…" ar="يرجى الانتظار…" /> : <Bi en="Create the compliance certificate" ar="إنشاء شهادة الامتثال" />}
          </button>
          {s.status === 'failed' && (
            <button type="button" className="secondary" style={{ marginInlineStart: 8 }} disabled={busy} onClick={() => run(() => api.zatcaRestart())}>
              <Bi en="Start again" ar="ابدأ من جديد" />
            </button>
          )}
        </div>
      )}

      {step === 3 && (
        <div className="zs-box">
          <div className="success"><Bi en="Step 1 complete: the compliance certificate was received." ar="اكتملت الخطوة 1: تم استلام شهادة الامتثال." /></div>
          <h4><Bi en="Step 2 · Test documents" ar="الخطوة 2 · مستندات الاختبار" /></h4>
          <p><BiLines en="We create and send 6 test documents to ZATCA: standard and simplified invoices, credit notes and debit notes." ar="ننشئ ونرسل 6 مستندات اختبار إلى الهيئة: فواتير ضريبية ومبسطة وإشعارات دائنة ومدينة." /></p>
          <Tests tests={s.tests} />
          <button type="button" disabled={busy} onClick={() => run(() => api.zatcaTests())}>
            {busy ? <Bi en="Please wait…" ar="يرجى الانتظار…" /> : <Bi en="Run the test documents" ar="تشغيل مستندات الاختبار" />}
          </button>
        </div>
      )}

      {step === 4 && (
        <div className="zs-box">
          <Tests tests={s.tests} />
          <div className="success"><Bi en="All 6 test documents passed." ar="نجحت مستندات الاختبار الستة جميعها." /></div>
          <h4><Bi en="Step 3 · Connect" ar="الخطوة 3 · الربط" /></h4>
          <p><BiLines en="Get the production certificate and switch your company to Phase 2." ar="احصل على شهادة التشغيل وانقل شركتك إلى المرحلة الثانية." /></p>
          <button type="button" disabled={busy} onClick={() => run(() => api.zatcaFinish())}>
            {busy ? <Bi en="Please wait…" ar="يرجى الانتظار…" /> : <Bi en="Connect to ZATCA" ar="الربط مع الهيئة" />}
          </button>
        </div>
      )}

      {s.status === 'failed' && s.tests?.length > 0 && <Tests tests={s.tests} />}
      {error && <div className="error" role="alert"><Message text={error} /></div>}
      <p className="zs-note"><BiLines en="Until the last step finishes, your company stays in Phase 1 and invoices as before. Nothing here is sent to ZATCA Production." ar="إلى أن تنتهي الخطوة الأخيرة تبقى شركتك في المرحلة الأولى وتصدر الفواتير كما كانت. لا يُرسل شيء هنا إلى بيئة الإنتاج." /></p>
    </div>
  );
}

export default function ZatcaSettings() {
  const { user } = useAuth();
  const canManage = user.role === 'owner';
  const load = useLoad(() => (canManage ? api.zatcaStatus() : Promise.resolve(null)), [canManage]);
  const s = load.data;
  const connected = s?.connected;
  const date = s?.connectedAt ? new Date(s.connectedAt).toLocaleDateString('en-GB', { timeZone: 'Asia/Riyadh' }) : '';

  return (
    <div className="content settings">
      <PageTitle
        eyebrow={{ en: 'Settings', ar: 'الإعدادات' }}
        en="ZATCA settings"
        ar="إعدادات الزكاة والضريبة"
        sub="Your e-invoicing compliance status with ZATCA."
        subAr="حالة التزامك بمتطلبات الفوترة الإلكترونية لدى هيئة الزكاة والضريبة والجمارك."
      />

      {!canManage && (
        <div className="readonly-banner">
          <BiLines en="Only the workspace owner can change ZATCA settings." ar="تغيير إعدادات الزكاة والضريبة متاح لمالك مساحة العمل فقط." />
        </div>
      )}

      {canManage && load.status === 'loading' && !s && <LoadingState noun={{ en: 'ZATCA settings', ar: 'إعدادات الهيئة' }} />}
      {canManage && load.status === 'error' && <ErrorState noun={{ en: 'ZATCA settings', ar: 'إعدادات الهيئة' }} error={load.error} onRetry={load.reload} />}

      {s && (
        <>
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
              <h3 style={{ margin: 0 }}>
                {s.phase === 2 ? <Bi en="Phase 2 — Integration" ar="المرحلة الثانية — الربط والتكامل" /> : <Bi en="Phase 1 — Generation" ar="المرحلة الأولى — الإصدار" />}
              </h3>
              <span className="badge">
                {connected ? <Bi en="Connected to ZATCA" ar="متصل بالهيئة" /> : <Bi en="Not connected" ar="غير متصل" />}
              </span>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 8 }}>
              <BiLines
                en={connected ? `Connected on ${date}. Environment: sandbox (testing only). Invoices are signed and kept, waiting to be sent to ZATCA.` : 'Your workspace is in Phase 1: invoices are generated in a compliant format with the Phase 1 QR code. Environment: sandbox (testing only).'}
                ar={connected ? `تم الربط في ${date}. البيئة: التجريبية (sandbox) للاختبار فقط. تُوقَّع الفواتير وتُحفظ بانتظار إرسالها إلى الهيئة.` : 'مساحة عملك على المرحلة الأولى: تُصدر الفواتير بصيغة متوافقة مع رمز QR للمرحلة الأولى. البيئة: التجريبية (sandbox) للاختبار فقط.'}
              />
            </p>
          </div>

          {s.signingWorkaround && (
            <div className="card zs-workaround">
              <strong><Bi en="Sandbox-only workaround" ar="حل مؤقت للبيئة التجريبية فقط" /></strong>
              <p>
                <BiLines
                  en="ZATCA’s sandbox returns a sample production certificate that does not belong to your signing key. In the sandbox only, documents are signed with the compliance certificate, which does. In simulation and production this never happens: a mismatch stops the setup."
                  ar="تُعيد البيئة التجريبية للهيئة شهادة تشغيل نموذجية لا تخص مفتاح التوقيع لديك. في البيئة التجريبية فقط تُوقَّع المستندات بشهادة الامتثال التي تخص مفتاحك. في بيئتي المحاكاة والإنتاج لا يحدث هذا أبدًا: عدم التطابق يوقف الإعداد."
                />
              </p>
            </div>
          )}

          {!connected && (
            <div className="card">
              <h3 style={{ marginTop: 0 }}><Bi en="Set up Phase 2" ar="إعداد المرحلة الثانية" /></h3>
              <Wizard s={s} reload={() => load.reload(true)} />
            </div>
          )}
        </>
      )}
    </div>
  );
}
