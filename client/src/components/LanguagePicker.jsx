import Dropdown from './Dropdown.jsx';
import { useLang } from '../context/LanguageContext.jsx';

// each choice is written in its own language; small screens show the short form
const option = (value, full, short) => ({
  value,
  label: (
    <>
      <span className="lang-full">{full}</span>
      <span className="lang-short">{short}</span>
    </>
  ),
});

const OPTIONS = [option('en', 'English', 'EN'), option('ar', 'العربية', 'ع'), option('both', 'English + العربية', 'EN ع')];

export default function LanguagePicker() {
  const { lang, setLang } = useLang();
  return (
    <div className="lang-picker">
      <Dropdown label="Language / اللغة" options={OPTIONS} value={lang} onChange={setLang} />
    </div>
  );
}
