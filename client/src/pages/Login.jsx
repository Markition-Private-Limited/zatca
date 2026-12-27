import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import DevSwitcher from '../components/DevSwitcher.jsx';
import { Ar, Bi, BiLines, Message, Title } from '../components/Bilingual.jsx';

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { setUser } = useAuth();

  const onChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const { user } = await api.login(form);
      setUser(user);
      navigate('/');
    } catch (err) {
      setError(err.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-shell">
      <DevSwitcher />
      <div className="auth-card">
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div>
            <div className="brand-name">ZATCA Invoicing</div>
            <div className="brand-sub"><Bi en="E-Invoicing" ar="الفوترة الإلكترونية" /></div>
          </div>
        </div>

        <Title en="Sign in" ar="تسجيل الدخول" className="" />
        <p className="auth-subtitle">
          <BiLines en="Welcome back. Sign in to your workspace." ar="مرحبًا بعودتك. سجّل الدخول إلى مساحة عملك." />
        </p>

        <form onSubmit={onSubmit}>
          <label><Bi en="Email" ar="البريد الإلكتروني" /></label>
          <input name="email" type="email" value={form.email} onChange={onChange} required />

          <label><Bi en="Password" ar="كلمة المرور" /></label>
          <input name="password" type="password" value={form.password} onChange={onChange} required />

          {error && <div className="error"><Message text={error} /></div>}

          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? <Bi en="Signing in..." ar="جارٍ تسجيل الدخول..." /> : <Bi en="Sign in" ar="تسجيل الدخول" />}
          </button>
        </form>

        <div className="auth-footer">
          <Link className="link" to="/signup">
            <BiLines en="Create an account" ar="إنشاء حساب" />
          </Link>
          <Link className="link" to="/forgot-password">
            <BiLines en="Forgot password?" ar="هل نسيت كلمة المرور؟" />
          </Link>
        </div>
      </div>
    </div>
  );
}
