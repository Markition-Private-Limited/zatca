// VAT categories, ZATCA's exemption reasons, and the ID types a customer can have.

export const VAT_CATEGORIES = Object.freeze({
  STANDARD: 'standard',
  ZERO_RATED: 'zero_rated',
  EXEMPT: 'exempt',
});
export const ALL_VAT_CATEGORIES = Object.values(VAT_CATEGORIES);

// The standard rate is NOT repeated anywhere else. It is a platform setting in the database
// (see utils/platformSettings.js); this is only the value it starts with on a new platform.
export const DEFAULT_STANDARD_RATE_PERCENT = 15;

// ZATCA's official tax exemption reasons: the codes and wording are copied from the table in
// "ZATCA Electronic Invoice XML Implementation Standard", version 1.2 (19 May 2023), section 11.2.4
// "VAT categories code", pages 32-33:
// https://zatca.gov.sa/ar/E-Invoicing/SystemsDevelopers/Documents/20230519_ZATCA_Electronic_Invoice_XML_Implementation_Standard_%20vF.pdf
// Nothing here is invented. Only the first letter of an English text is capitalised, and one
// typo in the official Arabic text of VATEX-SA-34-5 is corrected ("القيامة" is printed there, meaning
// "resurrection", for "القيمة" in "ضريبة القيمة المضافة").
// The document's code "VATEX-SA-OOS" belongs to category O (outside the scope of VAT), which is not one of our
// three categories, so it is not listed.
export const EXEMPTION_REASONS = Object.freeze([
  { code: 'VATEX-SA-29', category: VAT_CATEGORIES.EXEMPT, en: 'Financial services mentioned in Article 29 of the VAT Regulations', ar: 'الخدمات المالية' },
  { code: 'VATEX-SA-29-7', category: VAT_CATEGORIES.EXEMPT, en: 'Life insurance services mentioned in Article 29 of the VAT Regulations', ar: 'عقد تأمين على الحياة' },
  { code: 'VATEX-SA-30', category: VAT_CATEGORIES.EXEMPT, en: 'Real estate transactions mentioned in Article 30 of the VAT Regulations', ar: 'التوريدات العقارية المعفاة من الضريبة' },

  { code: 'VATEX-SA-32', category: VAT_CATEGORIES.ZERO_RATED, en: 'Export of goods', ar: 'صادرات السلع من المملكة' },
  { code: 'VATEX-SA-33', category: VAT_CATEGORIES.ZERO_RATED, en: 'Export of services', ar: 'صادرات الخدمات من المملكة' },
  { code: 'VATEX-SA-34-1', category: VAT_CATEGORIES.ZERO_RATED, en: 'The international transport of Goods', ar: 'النقل الدولي للسلع' },
  { code: 'VATEX-SA-34-2', category: VAT_CATEGORIES.ZERO_RATED, en: 'International transport of passengers', ar: 'النقل الدولي للركاب' },
  {
    code: 'VATEX-SA-34-3',
    category: VAT_CATEGORIES.ZERO_RATED,
    en: 'Services directly connected and incidental to a Supply of international passenger transport',
    ar: 'الخدمات المرتبطة مباشرة أو عرضياً بتوريد النقل الدولي للركاب',
  },
  { code: 'VATEX-SA-34-4', category: VAT_CATEGORIES.ZERO_RATED, en: 'Supply of a qualifying means of transport', ar: 'توريد وسائل النقل المؤهلة' },
  {
    code: 'VATEX-SA-34-5',
    category: VAT_CATEGORIES.ZERO_RATED,
    en: 'Any services relating to Goods or passenger transportation, as defined in article twenty five of these Regulations',
    ar: 'الخدمات ذات الصلة بنقل السلع أو الركاب، وفقاً للتعريف الوارد بالمادة الخامسة والعشرين من اللائحة التنفيذية لنظام ضريبة القيمة المضافة',
  },
  { code: 'VATEX-SA-35', category: VAT_CATEGORIES.ZERO_RATED, en: 'Medicines and medical equipment', ar: 'الأدوية والمعدات الطبية' },
  { code: 'VATEX-SA-36', category: VAT_CATEGORIES.ZERO_RATED, en: 'Qualifying metals', ar: 'المعادن المؤهلة' },
  { code: 'VATEX-SA-EDU', category: VAT_CATEGORIES.ZERO_RATED, en: 'Private education to citizen', ar: 'الخدمات التعليمية الخاصة للمواطنين' },
  { code: 'VATEX-SA-HEA', category: VAT_CATEGORIES.ZERO_RATED, en: 'Private healthcare to citizen', ar: 'الخدمات الصحية الخاصة للمواطنين' },
  { code: 'VATEX-SA-MLTRY', category: VAT_CATEGORIES.ZERO_RATED, en: 'Supply of qualified military goods', ar: 'توريد السلع العسكرية المؤهلة' },
]);

export const reasonsFor = (category) => EXEMPTION_REASONS.filter((r) => r.category === category);

// The commercial registration number (scheme "CRN", seller or buyer): exactly 10 digits. Checked on ZATCA's real sandbox:
// any other value (short, long, letters, Arabic digits) gets the warning BR-KSA-F-08. (The sandbox also warns BR-KSA-F-13
// for some 10-digit values such as 0000000000, 1111111111, 1234567890 or one starting with 0; ZATCA does not publish that
// rule, so it is not enforced here.)
export const CRN_PATTERN = /^\d{10}$/;
export const CRN_MESSAGE = 'The commercial registration (CR) number must be exactly 10 digits.';
export const crnProblem = (value) => (CRN_PATTERN.test(String(value ?? '').trim()) ? '' : CRN_MESSAGE);

// ZATCA's "other buyer ID" types (the scheme IDs of an invoice's buyer)
export const CUSTOMER_ID_TYPES = Object.freeze(['CRN', 'TIN', 'MOM', 'MLS', '700', 'SAG', 'NAT', 'GCC', 'IQA', 'PAS', 'OTH']);
