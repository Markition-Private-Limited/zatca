import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Ar, Bi, BiLines, Message } from '../components/Bilingual.jsx';

export default function AcceptInvite() {
  const [params] = useSearchParams();
  const [form, setForm] = useState({ mobile: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { refresh } = useAuth();

  const email = params.get('email') || '';
  const token = params.get('token') || '';

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await api.acceptInvite({ email, token, ...form });
      await refresh();
      navigate('/');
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
          <h1>Invalid invite</h1>
          <p className="page-title-ar"><Ar>دعوة غير صالحة</Ar></p>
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

        <h1>Join your team</h1>
        <p className="page-title-ar"><Ar>الانضمام إلى فريقك</Ar></p>
        <p className="auth-subtitle">
          <BiLines en={`Accepting invite for ${email}`} ar={<>قبول الدعوة الموجهة إلى <bdi>{email}</bdi></>} />
        </p>

        <form onSubmit={onSubmit}>
          <label><Bi en="Mobile number" ar="رقم الجوال" /></label>
          <input
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            required
          />
          <label><Bi en="Set a password" ar="تعيين كلمة مرور" /></label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
            minLength={8}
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
