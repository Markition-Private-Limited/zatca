import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { messageAr } from '../messages.js';
import { Bi, BiLines, Message, Title } from '../components/Bilingual.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import PasswordField, { passwordProblem } from '../components/PasswordField.jsx';
import { DEFAULT_PHONE, phoneProblem, toInternational } from '../data/phone.js';

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const [phone, setPhone] = useState(DEFAULT_PHONE);
  const [password, setPassword] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [serverProblems, setServerProblems] = useState({});
  const problems = { mobile: phoneProblem(phone), password: passwordProblem(password) };
  const shown = (k) => serverProblems[k] || (submitted ? problems[k] : null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { refresh } = useAuth();

  const email = params.get('email') || '';
  const token = params.get('token') || '';

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitted(true);
    if (problems.mobile || problems.password) return;
    setLoading(true);
    try {
      await api.acceptInvite({ email, token, mobile: toInternational(phone), password });
      await refresh();
      navigate('/');
    } catch (err) {
      const fields = err.data?.fields;
      if (fields) setServerProblems(Object.fromEntries(Object.entries(fields).map(([k, msg]) => [k, { en: msg, ar: messageAr(msg) || msg }])));
      else setError(err.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!email || !token) {
    return (
      <div className="auth-shell">
        <div className="auth-card">
          <Title en="Invalid invite" ar="دعوة غير صالحة" className="" />
          <p className="auth-subtitle">
            <BiLines en="This invite link is missing required information." ar="رابط الدعوة هذا تنقصه معلومات مطلوبة." />
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <div className="auth-card">
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div>
            <div className="brand-name">ZATCA Invoicing</div>
            <div className="brand-sub"><Bi en="E-Invoicing" ar="الفوترة الإلكترونية" /></div>
          </div>
        </div>

        <Title en="Join your team" ar="الانضمام إلى فريقك" className="" />
        <p className="auth-subtitle">
          <BiLines en={`Accepting invite for ${email}`} ar={<>قبول الدعوة الموجهة إلى <bdi>{email}</bdi></>} />
        </p>

        <form onSubmit={onSubmit} noValidate>
          <label htmlFor="invite-mobile"><Bi en="Mobile number" ar="رقم الجوال" /></label>
          <PhoneInput
            id="invite-mobile"
            value={phone}
            onChange={(v) => { setPhone(v); setServerProblems((p) => ({ ...p, mobile: undefined })); }}
            invalid={Boolean(shown('mobile'))}
            describedBy="invite-mobile-error"
          />
          {shown('mobile') && <small className="field-error" id="invite-mobile-error" role="alert"><BiLines en={shown('mobile').en} ar={shown('mobile').ar} /></small>}
          <label htmlFor="invite-password"><Bi en="Set a password" ar="تعيين كلمة مرور" /></label>
          <PasswordField
            id="invite-password"
            value={password}
            onChange={(v) => { setPassword(v); setServerProblems((p) => ({ ...p, password: undefined })); }}
            invalid={Boolean(shown('password'))}
          />
          {error && <div className="error"><Message text={error} /></div>}
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? (
              <BiLines en="Joining..." ar="جارٍ الانضمام..." />
            ) : (
              <BiLines en="Accept invite & sign in" ar="قبول الدعوة وتسجيل الدخول" />
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
