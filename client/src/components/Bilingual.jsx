// Everything on screen is in English and Arabic. These are the shared words and the ways to show both.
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
  Paid: { en: 'Paid', ar: 'مدفوعة' },
  Cancelled: { en: 'Void', ar: 'ملغاة' },
};
export const CUSTOMER_TYPES = {
  B2B: { en: 'Business (B2B)', ar: 'منشأة (B2B)' },
  B2C: { en: 'Individual (B2C)', ar: 'فرد (B2C)' },
};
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

export const Ar = ({ children }) => (
  <span lang="ar" dir="rtl" className="ar">
    {children}
  </span>
);

// "English / العربية" on one line: labels, buttons, table headings
export const Bi = ({ en, ar }) => (
  <span>
    {en} <span aria-hidden="true">/</span> <Ar>{ar}</Ar>
  </span>
);

// English with the Arabic on the line below: sentences, hints, menu items
export const BiLines = ({ en, ar }) => (
  <span className="bi-lines">
    {en}
    <Ar>{ar}</Ar>
  </span>
);

// A message that is only known in English when it arrives, such as a server error
export const Message = ({ text }) => {
  const ar = messageAr(text);
  return ar ? <BiLines en={text} ar={ar} /> : text;
};

// The heading of a page
export const PageTitle = ({ eyebrow, en, ar, sub, subAr }) => (
  <div>
    {eyebrow && <div className="eyebrow"><Bi {...eyebrow} /></div>}
    <h1 className="page-title">{en}</h1>
    <p className="page-title-ar"><Ar>{ar}</Ar></p>
    <div className="page-sub">
      <p>{sub}</p>
      <p><Ar>{subAr}</Ar></p>
    </div>
  </div>
);
