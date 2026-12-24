import { createContext, useContext, useLayoutEffect, useState } from 'react';

// 'en', 'ar' or 'both'. Arabic alone reads right to left; the other two read left to right.
const LanguageContext = createContext({ lang: 'both', setLang: () => {} });

export const useLang = () => useContext(LanguageContext);

// for places that need plain text, such as tooltips and placeholders
export const useText = () => {
  const { lang } = useLang();
  return (en, ar) => (lang === 'en' ? en : lang === 'ar' ? ar : `${en} / ${ar}`);
};

const saved = () => {
  const lang = localStorage.getItem('lang');
  return ['en', 'ar', 'both'].includes(lang) ? lang : 'both';
};

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(saved);

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.lang = lang === 'ar' ? 'ar' : 'en';
    root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    root.dataset.lang = lang;
    localStorage.setItem('lang', lang);
  }, [lang]);

  return <LanguageContext.Provider value={{ lang, setLang }}>{children}</LanguageContext.Provider>;
}
