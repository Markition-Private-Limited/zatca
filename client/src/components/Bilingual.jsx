// Everything on screen is in English, Arabic or both. These are the shared words and the ways to show them.
import { useLang } from '../context/LanguageContext.jsx';
import { messageAr } from '../messages.js';

export const VAT_AR = { 'Standard 15%': 'أساسية 15%', 'Zero-rated 0%': 'صفرية 0%', Exempt: 'معفاة' };
export const CATEGORY_AR = { Services: 'خدمات', Goods: 'سلع' };

// what the pages call each value in the data
export const TYPE_LABELS = {
  'Standard Tax Invoice': { en: 'Tax invoice', ar: 'فاتورة ضريبية' },
  'Simplified Tax Invoice': { en: 'Simplified tax invoice', ar: 'فاتورة ضريبية مبسطة' },
  'Credit Note': { en: 'Credit note', ar: 'إشعار دائن' },
  'Debit Note': { en: 'Debit note', ar: 'إشعار مدين' },
};
export const STATUS_LABELS = {
  Draft: { en: 'Draft', ar: 'مسودة' },
  Issued: { en: 'Issued', ar: 'صادرة' },
  Pending: { en: 'Pending', ar: 'قيد الانتظار' },
  Cleared: { en: 'Cleared', ar: 'تم التصريح' },
  Reported: { en: 'Reported', ar: 'تم الإبلاغ' },
  Rejected: { en: 'Rejected', ar: 'مرفوضة' },
};
export const CUSTOMER_TYPES = {
  B2B: { en: 'Business (B2B)', ar: 'منشأة (B2B)' },
  B2C: { en: 'Individual (B2C)', ar: 'فرد (B2C)' },
};
// what the saved records call the two kinds of customer
export const CUSTOMER_KINDS = { business: CUSTOMER_TYPES.B2B, individual: CUSTOMER_TYPES.B2C };

// the three VAT categories; the standard rate comes from the platform setting, never written here
export const vatLabel = (category, rate) =>
  ({
    standard: { en: `Standard ${rate}%`, ar: `أساسية ${rate}%` },
    zero_rated: { en: 'Zero-rated 0%', ar: 'صفرية 0%' },
    exempt: { en: 'Exempt', ar: 'معفاة' },
  })[category];

export const ROLE_LABELS = {
  owner: { en: 'Owner', ar: 'المالك' },
  accountant: { en: 'Accountant', ar: 'محاسب' },
  cashier: { en: 'Cashier', ar: 'أمين صندوق' },
  viewer: { en: 'Viewer', ar: 'مشاهد' },
};

// ZATCA "other buyer ID" schemes
export const ID_TYPES = [
  { value: 'CRN', en: 'Commercial registration (CR)', ar: 'السجل التجاري' },
  { value: 'TIN', en: 'Tax identification number', ar: 'الرقم المميز' },
  { value: 'MOM', en: 'Momrah license', ar: 'رخصة البلدية' },
  { value: 'MLS', en: 'MHRSD license', ar: 'رخصة الموارد البشرية' },
  { value: '700', en: '700 number', ar: 'الرقم الموحد 700' },
  { value: 'SAG', en: 'MISA license', ar: 'رخصة الاستثمار' },
  { value: 'NAT', en: 'National ID', ar: 'الهوية الوطنية' },
  { value: 'GCC', en: 'GCC ID', ar: 'هوية خليجية' },
  { value: 'IQA', en: 'Iqama', ar: 'الإقامة' },
  { value: 'PAS', en: 'Passport', ar: 'جواز السفر' },
  { value: 'OTH', en: 'Other ID', ar: 'هوية أخرى' },
];

// Each of these follows the chosen language: English, Arabic or both.
const Arabic = ({ children }) => (
  <span lang="ar" dir="rtl" className="ar">
    {children}
  </span>
);

// the Arabic of a pair: nothing when only English is wanted
export const Ar = ({ children }) => {
  const { lang } = useLang();
  if (lang === 'en') return null;
  if (lang === 'ar') return <span lang="ar">{children}</span>;
  return <Arabic>{children}</Arabic>;
};

// English written next to an <Ar>: hidden when only Arabic is wanted
export const En = ({ children }) => (useLang().lang === 'ar' ? null : children);

// "English / العربية" on one line: labels, buttons, table headings
export const Bi = ({ en, ar }) => {
  const { lang } = useLang();
  if (lang !== 'both') return <span>{lang === 'ar' ? ar || en : en}</span>;
  return (
    <span>
      {en} <span aria-hidden="true">/</span> <Arabic>{ar}</Arabic>
    </span>
  );
};

// English with the Arabic on the line below: sentences, hints, menu items
export const BiLines = ({ en, ar }) => {
  const { lang } = useLang();
  return (
    <span className="bi-lines">
      {lang === 'ar' ? ar || en : en}
      {lang === 'both' && <Arabic>{ar}</Arabic>}
    </span>
  );
};

// A name typed in both languages, with the Arabic small under the English when both are wanted
export const Name = ({ en, ar, className }) => {
  const { lang } = useLang();
  return (
    <>
      <span className={className}>{lang === 'ar' ? ar || en : en}</span>
      {lang === 'both' && ar && <span className="sub"><Arabic>{ar}</Arabic></span>}
    </>
  );
};

// A message that is only known in English when it arrives, such as a server error
export const Message = ({ text }) => {
  const ar = messageAr(text);
  return ar ? <BiLines en={text} ar={ar} /> : text;
};

// A title with the Arabic on the line below it
export const Title = ({ en, ar, className = 'page-title', arClass = 'page-title-ar' }) => {
  const { lang } = useLang();
  return (
    <>
      <h1 className={className}>{lang === 'ar' ? ar : en}</h1>
      {lang === 'both' && <p className={arClass}><Arabic>{ar}</Arabic></p>}
    </>
  );
};

// The heading of a page
export const PageTitle = ({ eyebrow, en, ar, sub, subAr }) => (
  <div>
    {eyebrow && <div className="eyebrow"><Bi {...eyebrow} /></div>}
    <Title en={en} ar={ar} />
    <div className="page-sub">
      <En><p>{sub}</p></En>
      <p><Ar>{subAr}</Ar></p>
    </div>
  </div>
);
