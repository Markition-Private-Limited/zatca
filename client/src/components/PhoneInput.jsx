// A mobile number: pick the country (with its flag), type the number. value is { country, digits } (see data/phone.js).
import { useState } from 'react';
import * as Flags from 'country-flag-icons/react/3x2';
import Dropdown from './Dropdown.jsx';
import { COUNTRIES, countryOf, nationalDigits, formatNational } from '../data/phone.js';
import { useText } from '../context/LanguageContext.jsx';

const Flag = ({ code }) => {
  const F = Flags[code];
  return F ? <F className="flag" aria-hidden="true" /> : <span className="flag" />;
};

export default function PhoneInput({ value, onChange, onBlur, invalid, describedBy, id }) {
  const t = useText();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase().replace(/^\+/, '');
  const options = COUNTRIES
    .filter((c) => !q || c.en.toLowerCase().includes(q) || c.ar.includes(q) || c.dial.startsWith(q) || c.code.toLowerCase() === q)
    .map((c) => ({
      value: c.code,
      label: <span className="country-option"><Flag code={c.code} /><span className="country-name">{t(c.en, c.ar)}</span><bdi className="country-dial">+{c.dial}</bdi></span>,
      short: <span className="country-short"><Flag code={c.code} /><bdi>+{c.dial}</bdi></span>,
    }));
  const current = countryOf(value.country);

  return (
    <div className={`phone-field${invalid ? ' invalid' : ''}`} dir="ltr">
      <Dropdown
        label={t('Country code', 'رمز الدولة')}
        options={options}
        value={value.country}
        current={{ value: current.code, label: current.en, short: <span className="country-short"><Flag code={current.code} /><bdi>+{current.dial}</bdi></span> }}
        onSearch={setQuery}
        onChange={(code) => onChange({ country: code, digits: value.digits })}
      />
      <input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        dir="ltr"
        placeholder={value.country === 'SA' ? '5X XXX XXXX' : ''}
        value={formatNational(value.country, value.digits)}
        maxLength={20}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={invalid ? 'invalid' : ''}
        onChange={(e) => onChange({ country: value.country, digits: nationalDigits(value.country, e.target.value).slice(0, 15) })}
        onBlur={onBlur}
      />
    </div>
  );
}
