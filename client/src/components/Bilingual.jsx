export const VAT_AR = { 'Standard 15%': 'أساسية 15%', 'Zero-rated 0%': 'صفرية 0%', Exempt: 'معفاة' };
export const CATEGORY_AR = { Services: 'خدمات', Goods: 'سلع' };

export const Ar = ({ children }) => (
  <span lang="ar" dir="rtl" className="ar">
    {children}
  </span>
);

// "English / العربية" on one line
export const Bi = ({ en, ar }) => (
  <span>
    {en} <span aria-hidden="true">/</span> <Ar>{ar}</Ar>
  </span>
);
