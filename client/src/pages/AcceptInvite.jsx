import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';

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
          <p className="auth-subtitle">This invite link is missing required information.</p>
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
            <div className="brand-sub">E-Invoicing</div>
          </div>
        </div>

        <h1>Join your team</h1>
        <p className="auth-subtitle">Accepting invite for {email}</p>

        <form onSubmit={onSubmit}>
          <label>Mobile number</label>
          <input
            value={form.mobile}
            onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            required
          />
          <label>Set a password</label>
          <input
            type="password"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            required
            minLength={8}
          />
          {error && <div className="error">{error}</div>}
          <button type="submit" disabled={loading} style={{ width: '100%' }}>
            {loading ? 'Joining...' : 'Accept invite & sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
