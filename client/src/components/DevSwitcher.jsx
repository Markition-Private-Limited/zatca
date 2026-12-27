// Development only: put the test data back to its starting state. It shows only when the server says development mode
// is on (see context/AuthContext.jsx), so it never appears in a deployed app. Development mode always signs in as the
// test company's owner.
import { useState } from 'react';
import { api } from '../api/client.js';
import { useAuth, DEV_SIGNED_OUT_KEY } from '../context/AuthContext.jsx';
import { Bi } from './Bilingual.jsx';

export default function DevSwitcher() {
  const { dev } = useAuth();
  const [busy, setBusy] = useState(false);
  if (!dev) return null;

  const reset = async () => {
    if (!window.confirm('Reset all test data to the starting state?\nإعادة ضبط كل بيانات الاختبار إلى الحالة الأولى؟')) return;
    setBusy(true);
    try {
      await api.devReset();
      sessionStorage.removeItem(DEV_SIGNED_OUT_KEY);
      window.location.assign('/');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="dev-switcher" role="group" aria-label="Development tools">
      <span className="dev-tag">DEV</span>
      <button type="button" className="dev-reset" disabled={busy} onClick={reset}>
        <Bi en="Reset test data" ar="إعادة ضبط بيانات الاختبار" />
      </button>
    </div>
  );
}
