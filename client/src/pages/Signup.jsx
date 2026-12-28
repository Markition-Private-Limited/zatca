import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { messageAr } from '../messages.js';
import { Bi, BiLines, Message, Title } from '../components/Bilingual.jsx';
import PhoneInput from '../components/PhoneInput.jsx';
import PasswordField, { passwordProblem } from '../components/PasswordField.jsx';
import { DEFAULT_PHONE, phoneProblem, toInternational } from '../data/phone.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/; // the same rule as the server

const emailProblem = (value) => {
  const v = value.trim();
  if (!v) return { en: 'Enter your email address.', ar: 'أدخل بريدك الإلكتروني.' };
  if (!EMAIL_RE.test(v) || v.length > 254) return { en: 'Enter a valid email address, like name@company.com.', ar: 'أدخل بريدًا إلكترونيًا صحيحًا مثل name@company.com.' };
  return null;
};

const Problem = ({ id, problem }) => (problem ? (
  <small className="field-error" id={id} role="alert"><BiLines en={problem.en} ar={problem.ar} /></small>
) : null);

export default function Signup() {
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState(DEFAULT_PHONE);
  const [password, setPassword] = useState('');
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [serverProblems, setServerProblems] = useState({}); // what the server refused, by field
  const [error, setError] = useState('');
  const [existingAccount, setExistingAccount] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const problems = { email: emailProblem(email), mobile: phoneProblem(phone), password: passwordProblem(password) };
  const shown = (k) => serverProblems[k] || (touched[k] || submitted ? problems[k] : null);
  const touch = (k) => setTouched((t) => ({ ...t, [k]: true }));
  const edit = (k, set) => (value) => {
    set(value);
    setServerProblems((p) => ({ ...p, [k]: undefined }));
    setError('');
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setExistingAccount(false);
    setSubmitted(true);
    const firstBad = ['email', 'mobile', 'password'].find((k) => problems[k]);
    if (firstBad) {
      document.getElementById(`signup-${firstBad}`)?.focus();
      return;
    }
    setLoading(true);
    try {
      const { user } = await api.signup({ email: email.trim(), mobile: toInternational(phone), password });
      setUser(user);
      navigate('/company-setup');
    } catch (err) {
      const fields = err.data?.fields;
      if (fields) {
        setServerProblems(Object.fromEntries(Object.entries(fields).map(([k, msg]) => [k, { en: msg, ar: messageAr(msg) || msg }])));
        document.getElementById(`signup-${Object.keys(fields)[0]}`)?.focus();
      } else {
        setError(err.data?.error || err.message);
        if (err.data?.action === 'sign_in') setExistingAccount(true);
      }
    } finally {
      setLoading(false);
    }
  };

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

        <Title en="Create your account" ar="إنشاء حسابك" className="" />
        <p className="auth-subtitle">
          <BiLines
            en="Start your free trial — no card required."
            ar="ابدأ فترتك التجريبية المجانية دون الحاجة إلى بطاقة بنكية."
          />
        </p>

        <form onSubmit={onSubmit} noValidate>
          <label htmlFor="signup-email"><Bi en="Email" ar="البريد الإلكتروني" /></label>
          <input
            id="signup-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={254}
            placeholder="name@company.com"
            value={email}
            className={shown('email') ? 'invalid' : ''}
            aria-invalid={shown('email') ? true : undefined}
            aria-describedby="signup-email-error"
            onChange={(e) => edit('email', setEmail)(e.target.value)}
            onBlur={() => { setEmail((v) => v.trim()); if (email.trim()) touch('email'); }}
          />
          <Problem id="signup-email-error" problem={shown('email')} />

          <label htmlFor="signup-mobile"><Bi en="Mobile number" ar="رقم الجوال" /></label>
          <PhoneInput
            id="signup-mobile"
            value={phone}
            onChange={edit('mobile', setPhone)}
            onBlur={() => phone.digits && touch('mobile')}
            invalid={Boolean(shown('mobile'))}
            describedBy="signup-mobile-error"
          />
          <Problem id="signup-mobile-error" problem={shown('mobile')} />

          <label htmlFor="signup-password"><Bi en="Password" ar="كلمة المرور" /></label>
          <PasswordField
            id="signup-password"
            value={password}
            onChange={edit('password', setPassword)}
            onBlur={() => password && touch('password')}
            invalid={Boolean(shown('password'))}
            describedBy="signup-password-error"
          />
          {serverProblems.password && <Problem id="signup-password-error" problem={serverProblems.password} />}

          {error && (
            <div className="error">
              {existingAccount ? (
                <BiLines
                  en={<>{error} <Link className="link" to="/login">Sign in instead</Link></>}
                  ar={<>{messageAr(error)} <Link className="link" to="/login">سجّل الدخول</Link></>}
                />
              ) : (
                <Message text={error} />
              )}
            </div>
          )}

          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? <Bi en="Creating account..." ar="جارٍ إنشاء الحساب..." /> : <Bi en="Sign up" ar="إنشاء الحساب" />}
          </button>
        </form>

        <div className="auth-footer" style={{ justifyContent: 'center' }}>
          <BiLines
            en={<>Already have an account? <Link className="link" to="/login">Sign in</Link></>}
            ar={<>هل لديك حساب بالفعل؟ <Link className="link" to="/login">تسجيل الدخول</Link></>}
          />
        </div>
      </div>
    </div>
  );
}
