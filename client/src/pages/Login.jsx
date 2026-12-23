import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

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
      <div className="auth-card">
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div>
            <div className="brand-name">ZATCA Invoicing</div>
            <div className="brand-sub">E-Invoicing</div>
          </div>
        </div>

        <h1>Sign in</h1>
        <p className="auth-subtitle">Welcome back. Sign in to your workspace.</p>

        <form onSubmit={onSubmit}>
          <label>Email</label>
          <input name="email" type="email" value={form.email} onChange={onChange} required />

          <label>Password</label>
          <input name="password" type="password" value={form.password} onChange={onChange} required />

          {error && <div className="error">{error}</div>}

          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="auth-footer">
          <Link className="link" to="/signup">
            Create an account
          </Link>
          <Link className="link" to="/forgot-password">
            Forgot password?
          </Link>
        </div>
      </div>
    </div>
  );
}
