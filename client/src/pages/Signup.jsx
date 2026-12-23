import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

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
            <div className="brand-sub">E-Invoicing</div>
          </div>
        </div>

        <h1>Create your account</h1>
        <p className="auth-subtitle">Start your free trial — no card required.</p>

        <form onSubmit={onSubmit}>
          <label>Email</label>
          <input name="email" type="email" value={form.email} onChange={onChange} required />

          <label>Mobile number</label>
          <input name="mobile" type="tel" value={form.mobile} onChange={onChange} required />

          <label>Password</label>
          <input name="password" type="password" value={form.password} onChange={onChange} required minLength={8} />

          {error && (
            <div className="error">
              {error}
              {existingAccount && (
                <>
                  {' '}
                  <Link className="link" to="/login">
                    Sign in instead
                  </Link>
                </>
              )}
            </div>
          )}

          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Creating account...' : 'Sign up'}
          </button>
        </form>

        <div className="auth-footer" style={{ justifyContent: 'center' }}>
          <span>
            Already have an account?{' '}
            <Link className="link" to="/login">
              Sign in
            </Link>
          </span>
        </div>
      </div>
    </div>
  );
}
