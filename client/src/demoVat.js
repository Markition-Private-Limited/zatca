// What the server's /api/vat answers, for the demo site that runs without a server.
// Signed-in accounts never use this: they always get the rate and the reasons from the server.
// The reasons are ZATCA's official ones; keep this list the same as server/src/constants/vat.js
// (source: ZATCA Electronic Invoice XML Implementation Standard v1.2, section 11.2.4).
export const DEMO_VAT = {
  standardRate: 15,
  categories: ['standard', 'zero_rated', 'exempt'],
  exemptionReasons: [
    { code: 'VATEX-SA-29', category: 'exempt', en: 'Financial services mentioned in Article 29 of the VAT Regulations', ar: 'الخدمات المالية' },
    { code: 'VATEX-SA-29-7', category: 'exempt', en: 'Life insurance services mentioned in Article 29 of the VAT Regulations', ar: 'عقد تأمين على الحياة' },
    { code: 'VATEX-SA-30', category: 'exempt', en: 'Real estate transactions mentioned in Article 30 of the VAT Regulations', ar: 'التوريدات العقارية المعفاة من الضريبة' },
    { code: 'VATEX-SA-32', category: 'zero_rated', en: 'Export of goods', ar: 'صادرات السلع من المملكة' },
    { code: 'VATEX-SA-33', category: 'zero_rated', en: 'Export of services', ar: 'صادرات الخدمات من المملكة' },
    { code: 'VATEX-SA-34-1', category: 'zero_rated', en: 'The international transport of Goods', ar: 'النقل الدولي للسلع' },
    { code: 'VATEX-SA-34-2', category: 'zero_rated', en: 'International transport of passengers', ar: 'النقل الدولي للركاب' },
    {
      code: 'VATEX-SA-34-3',
      category: 'zero_rated',
      en: 'Services directly connected and incidental to a Supply of international passenger transport',
      ar: 'الخدمات المرتبطة مباشرة أو عرضياً بتوريد النقل الدولي للركاب',
    },
    { code: 'VATEX-SA-34-4', category: 'zero_rated', en: 'Supply of a qualifying means of transport', ar: 'توريد وسائل النقل المؤهلة' },
    {
      code: 'VATEX-SA-34-5',
      category: 'zero_rated',
      en: 'Any services relating to Goods or passenger transportation, as defined in article twenty five of these Regulations',
      ar: 'الخدمات ذات الصلة بنقل السلع أو الركاب، وفقاً للتعريف الوارد بالمادة الخامسة والعشرين من اللائحة التنفيذية لنظام ضريبة القيمة المضافة',
    },
    { code: 'VATEX-SA-35', category: 'zero_rated', en: 'Medicines and medical equipment', ar: 'الأدوية والمعدات الطبية' },
    { code: 'VATEX-SA-36', category: 'zero_rated', en: 'Qualifying metals', ar: 'المعادن المؤهلة' },
    { code: 'VATEX-SA-EDU', category: 'zero_rated', en: 'Private education to citizen', ar: 'الخدمات التعليمية الخاصة للمواطنين' },
    { code: 'VATEX-SA-HEA', category: 'zero_rated', en: 'Private healthcare to citizen', ar: 'الخدمات الصحية الخاصة للمواطنين' },
    { code: 'VATEX-SA-MLTRY', category: 'zero_rated', en: 'Supply of qualified military goods', ar: 'توريد السلع العسكرية المؤهلة' },
  ],
};
