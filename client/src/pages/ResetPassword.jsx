import { useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Ar, Bi, BiLines, Message } from '../components/Bilingual.jsx';

export default function ResetPassword() {
  const [params] = useSearchParams();
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const email = params.get('email') || '';
  const token = params.get('token') || '';

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.resetPassword({ email, token, password });
      setDone(true);
      setTimeout(() => navigate('/login'), 1500);
    } catch (err) {
      setError(err.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  if (!email || !token) {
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
          <h1>Invalid link</h1>
          <p className="page-title-ar"><Ar>رابط غير صالح</Ar></p>
          <p className="auth-subtitle">
            <BiLines
              en="This password reset link is missing required information."
              ar="رابط إعادة تعيين كلمة المرور هذا تنقصه معلومات مطلوبة."
            />
          </p>
          <Link className="link" to="/forgot-password">
            <Bi en="Request a new link" ar="طلب رابط جديد" />
          </Link>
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

        <h1>Set a new password</h1>
        <p className="page-title-ar"><Ar>تعيين كلمة مرور جديدة</Ar></p>
        <p className="auth-subtitle">
          <BiLines en="Choose a strong password for your account." ar="اختر كلمة مرور قوية لحسابك." />
        </p>

        <form onSubmit={onSubmit}>
          <label><Bi en="New password" ar="كلمة المرور الجديدة" /></label>
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          {error && <div className="error"><Message text={error} /></div>}
          {done && (
            <div className="success">
              <BiLines
                en="Password reset. Redirecting to sign in..."
                ar="تمت إعادة تعيين كلمة المرور. جارٍ الانتقال إلى تسجيل الدخول..."
              />
            </div>
          )}
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? <Bi en="Saving..." ar="جارٍ الحفظ..." /> : <Bi en="Reset password" ar="إعادة تعيين كلمة المرور" />}
          </button>
        </form>
      </div>
    </div>
  );
}
