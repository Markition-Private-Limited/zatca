// Development only: switch between the four roles with one click, or put the test data back to its starting state.
// It shows only when the server says development mode is on (see context/AuthContext.jsx), so it never appears in
// a deployed app.
import { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth, DEV_ROLE_KEY, DEV_SIGNED_OUT_KEY } from '../context/AuthContext.jsx';
import { Bi, ROLE_LABELS } from './Bilingual.jsx';

const ROLES = ['owner', 'accountant', 'cashier', 'viewer'];

export default function DevSwitcher() {
  const { dev, user } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!dev) return null;

  const go = async (action) => {
    setBusy(true);
    try {
      await action();
      sessionStorage.removeItem(DEV_SIGNED_OUT_KEY);
      // a full reload, so every screen starts again as the new role
      window.location.assign(window.location.pathname === '/login' ? '/' : window.location.pathname + window.location.search);
    } finally {
      setBusy(false);
    }
  };
  const switchTo = (role) => go(async () => {
    await api.devLogin(role);
    localStorage.setItem(DEV_ROLE_KEY, role);
  });
  const reset = () => {
    if (!window.confirm('Reset all test data to the starting state?\nإعادة ضبط كل بيانات الاختبار إلى الحالة الأولى؟')) return;
    go(async () => {
      await api.devReset();
      localStorage.setItem(DEV_ROLE_KEY, 'owner');
    });
  };

  return (
    <div className="dev-switcher" role="group" aria-label="Development tools">
      <span className="dev-tag">DEV</span>
      {ROLES.map((role) => (
        <button key={role} type="button" disabled={busy} className={user?.role === role ? 'on' : ''} aria-pressed={user?.role === role} onClick={() => switchTo(role)}>
          <Bi {...ROLE_LABELS[role]} />
        </button>
      ))}
      <button type="button" className="dev-reset" disabled={busy} onClick={reset}>
        <Bi en="Reset test data" ar="إعادة ضبط بيانات الاختبار" />
      </button>
    </div>
  );
}
