import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { messageAr } from '../messages.js';
import { Ar, Bi, BiLines, Message } from '../components/Bilingual.jsx';

export default function Signup() {
  const [form, setForm] = useState({ email: '', mobile: '', password: '' });
  const [error, setError] = useState('');
  const [existingAccount, setExistingAccount] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setExistingAccount(false);
    setLoading(true);
    try {
      const { user } = await api.signup(form);
      setUser(user);
      navigate('/company-setup');
    } catch (err) {
      setError(err.data?.error || err.message);
      if (err.data?.action === 'sign_in') setExistingAccount(true);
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

        <h1>Create your account</h1>
        <p className="page-title-ar"><Ar>إنشاء حسابك</Ar></p>
        <p className="auth-subtitle">
          <BiLines
            en="Start your free trial — no card required."
            ar="ابدأ فترتك التجريبية المجانية دون الحاجة إلى بطاقة بنكية."
          />
        </p>

        <form onSubmit={onSubmit}>
          <label><Bi en="Email" ar="البريد الإلكتروني" /></label>
          <input name="email" type="email" value={form.email} onChange={onChange} required />

          <label><Bi en="Mobile number" ar="رقم الجوال" /></label>
          <input name="mobile" type="tel" value={form.mobile} onChange={onChange} required />

          <label><Bi en="Password" ar="كلمة المرور" /></label>
          <input name="password" type="password" value={form.password} onChange={onChange} required minLength={8} />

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
