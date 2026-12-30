// A password box with a show/hide button and the three rules ticking off as the person types.
import { useState } from 'react';
import { Bi } from './Bilingual.jsx';
import { IconEye } from './icons.jsx';
import { useText } from '../context/LanguageContext.jsx';

export const PASSWORD_RULES = [
  { key: 'length', en: 'At least 8 characters', ar: '8 أحرف على الأقل', ok: (p) => p.length >= 8 && p.length <= 72 },
  { key: 'letter', en: 'A letter', ar: 'حرف واحد على الأقل', ok: (p) => /[A-Za-z\u0600-\u06FF]/.test(p) },
  { key: 'number', en: 'A number', ar: 'رقم واحد على الأقل', ok: (p) => /\d/.test(p) },
];

export const passwordProblem = (p) => (PASSWORD_RULES.every((r) => r.ok(p))
  ? null
  : { en: 'Use at least 8 characters with a letter and a number.', ar: 'استخدم 8 أحرف على الأقل تتضمن حرفًا ورقمًا.' });

export default function PasswordField({ value, onChange, onBlur, invalid, describedBy, id, autoComplete = 'new-password', showRules = true }) {
  const t = useText();
  const [shown, setShown] = useState(false);
  return (
    <>
      <div className={`password-field${invalid ? ' invalid' : ''}`}>
        <input
          id={id}
          type={shown ? 'text' : 'password'}
          value={value}
          maxLength={72}
          autoComplete={autoComplete}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={invalid ? 'invalid' : ''}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
        />
        <button
          type="button"
          className="password-toggle"
          aria-label={shown ? t('Hide password', 'إخفاء كلمة المرور') : t('Show password', 'إظهار كلمة المرور')}
          aria-pressed={shown}
          onClick={() => setShown((s) => !s)}
        >
          <IconEye />
          {shown && <span className="password-strike" aria-hidden="true" />}
        </button>
      </div>
      {showRules && (
        <ul className="password-rules" aria-label={t('Password rules', 'شروط كلمة المرور')}>
          {PASSWORD_RULES.map((r) => (
            <li key={r.key} className={r.ok(value) ? 'met' : invalid ? 'unmet' : ''}>
              <span aria-hidden="true">{r.ok(value) ? '✓' : '•'}</span> <Bi en={r.en} ar={r.ar} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
