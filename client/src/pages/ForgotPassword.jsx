import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { Ar, Bi, BiLines, Message } from '../components/Bilingual.jsx';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.forgotPassword({ email });
      setMessage(res.message);
    } catch (err) {
      setMessage(err.data?.error || err.message);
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

        <h1>Reset your password</h1>
        <p className="page-title-ar"><Ar>إعادة تعيين كلمة المرور</Ar></p>
        <p className="auth-subtitle">
          <BiLines en="We'll email you a link to reset it." ar="سنرسل إلى بريدك الإلكتروني رابطًا لإعادة تعيينها." />
        </p>

        <form onSubmit={onSubmit}>
          <label><Bi en="Email" ar="البريد الإلكتروني" /></label>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          {message && <div className="success"><Message text={message} /></div>}
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? <Bi en="Sending..." ar="جارٍ الإرسال..." /> : <Bi en="Send reset link" ar="إرسال رابط إعادة التعيين" />}
          </button>
        </form>

        <div className="auth-footer" style={{ justifyContent: 'center' }}>
          <Link className="link" to="/login">
            <Bi en="Back to sign in" ar="العودة إلى تسجيل الدخول" />
          </Link>
        </div>
      </div>
    </div>
  );
}
