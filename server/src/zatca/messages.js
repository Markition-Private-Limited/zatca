// ZATCA's error and warning codes, put into plain English and Arabic, pointing at what to fix.
// ZATCA sends { type, code, category, message }. The codes below are the ones in ZATCA's own rule files
// (the SDK's "20210819_ZATCA_E-invoice_Validation_Rules" and the API descriptions clearance.pdf / reporting.pdf).
// Anything not listed here is shown as ZATCA wrote it ("original"), under a general sentence.
//
// explainMessage() returns { type, code, category, original, en, ar, fieldEn, fieldAr, who }
//   who: 'you' (the user can fix it) | 'support' (needs us) | 'info' (nothing to do)

const SUPPORT = { fieldEn: 'Nothing to change by hand. Contact support.', fieldAr: 'لا يوجد ما يمكن تغييره يدويًا. تواصل مع الدعم.' };

// first match wins; `match` runs on the code, and `text` on ZATCA's message
const RULES = [
  {
    id: 'duplicate',
    match: (c, t) => /duplicate|already (been )?(reported|submitted|cleared)|previously submitted/i.test(`${c} ${t}`),
    en: 'ZATCA already has this document. It was recorded as accepted and will not be sent again.',
    ar: 'لدى الهيئة هذا المستند مسبقًا. تم تسجيله كمقبول ولن يُرسل مرة أخرى.',
    who: 'info',
    fieldEn: 'Nothing to do.', fieldAr: 'لا يوجد إجراء.',
  },
  {
    id: 'hash',
    match: (c, t) => /invalid-invoice-hash|invoicehash_qrcode_invalid|hash.*(does not match|mismatch)|Invalid-InvoiceHash/i.test(`${c} ${t}`) && !/previous/i.test(t),
    en: 'The document’s fingerprint (hash) does not match what ZATCA calculated. The document may have been altered after it was signed.',
    ar: 'بصمة المستند (الهاش) لا تطابق ما حسبته الهيئة. ربما تم تعديل المستند بعد توقيعه.',
    who: 'support', ...SUPPORT,
  },
  {
    id: 'pih',
    match: (c, t) => /^KSA-13$|BR-KSA-26|BR-KSA-61|\bPIH\b|previous invoice hash/i.test(`${c} ${t}`),
    en: 'The previous-invoice hash does not match the chain ZATCA expects. The documents were not signed in the right order.',
    ar: 'هاش الفاتورة السابقة لا يطابق السلسلة التي تتوقعها الهيئة. لم يتم توقيع المستندات بالترتيب الصحيح.',
    who: 'support', ...SUPPORT,
  },
  {
    id: 'vat-not-in-certificate',
    match: (c, t) => /^certificate-permissions$/i.test(c) || /only allowed to use the vat number that exists in the authentication certificate/i.test(t),
    en: 'ZATCA only accepts documents for the VAT number inside the authentication certificate. In the ZATCA sandbox that number is 399999999900003.',
    ar: 'تقبل الهيئة المستندات فقط للرقم الضريبي الموجود في شهادة المصادقة. في البيئة التجريبية للهيئة هذا الرقم هو 399999999900003.',
    who: 'you', fieldEn: 'Settings → Company: set the VAT number to 399999999900003 (sandbox only), then set up ZATCA again.', fieldAr: 'الإعدادات ← الشركة: اجعل الرقم الضريبي 399999999900003 (للبيئة التجريبية فقط)، ثم أعد إعداد الربط بالهيئة.',
  },
  {
    id: 'cert-expired',
    match: (c, t) => /certificate/i.test(`${c} ${t}`) && /expire|validity period|not yet valid|no longer valid/i.test(`${c} ${t}`),
    en: 'The ZATCA certificate has expired. New documents cannot be accepted until the certificate is renewed.',
    ar: 'انتهت صلاحية شهادة الهيئة. لن تُقبل المستندات الجديدة حتى يتم تجديد الشهادة.',
    who: 'you', fieldEn: 'Settings → ZATCA: set up the connection again.', fieldAr: 'الإعدادات ← الزكاة والضريبة: أعد إعداد الربط.',
  },
  {
    id: 'cert-issuer-warning',
    match: (c) => /^certificate-issuer-name$/i.test(c),
    en: 'ZATCA noted that the signing certificate’s issuer is not the usual one. This is normal in the ZATCA sandbox.',
    ar: 'أشارت الهيئة إلى أن جهة إصدار شهادة التوقيع ليست المعتادة. هذا أمر طبيعي في بيئة التجربة.',
    who: 'info', sandbox: true, fieldEn: 'Nothing to do in the sandbox.', fieldAr: 'لا يوجد إجراء في بيئة التجربة.',
  },
  {
    id: 'signing-cert-warning',
    match: (c, t, type) => /^invalid-signing-certificate$/i.test(c) && String(type).toUpperCase() === 'WARNING',
    en: 'ZATCA noted that the signing certificate is not one of its production certificates. This is normal in the ZATCA sandbox.',
    ar: 'أشارت الهيئة إلى أن شهادة التوقيع ليست من شهادات التشغيل الخاصة بها. هذا أمر طبيعي في بيئة التجربة.',
    who: 'info', sandbox: true, fieldEn: 'Nothing to do in the sandbox.', fieldAr: 'لا يوجد إجراء في بيئة التجربة.',
  },
  {
    id: 'cr-number',
    match: (c) => /^BR-KSA-F-(08|13)$/i.test(c),
    en: 'ZATCA thinks a commercial registration (CR) number on this document is wrong. A CR number is exactly 10 digits.',
    ar: 'ترى الهيئة أن رقم السجل التجاري في هذا المستند غير صحيح. رقم السجل التجاري يتكوّن من 10 أرقام بالضبط.',
    who: 'you', fieldEn: 'Company settings (seller) or Customers (buyer): check the CR number.', fieldAr: 'إعدادات الشركة (البائع) أو العملاء (المشتري): تحقق من رقم السجل التجاري.',
  },
  {
    id: 'signature',
    match: (c, t) => /invalid-digital-signature|signature_errors|digital signature|cryptographic stamp|BR-KSA-2[89]|BR-KSA-30|invalid.*(certificate|stamp)|certificate.*(invalid|not valid)/i.test(`${c} ${t}`),
    en: 'ZATCA could not verify the digital signature or the certificate on this document.',
    ar: 'لم تتمكن الهيئة من التحقق من التوقيع الرقمي أو الشهادة على هذا المستند.',
    who: 'you', fieldEn: 'Settings → ZATCA: check the connection or set it up again. If it keeps happening, contact support.', fieldAr: 'الإعدادات ← الزكاة والضريبة: تحقق من الربط أو أعد إعداده. إذا تكرر ذلك فتواصل مع الدعم.',
  },
  {
    id: 'note-reason',
    match: (c, t) => /BR-KSA-17\b|BR-KSA-F-06-C13|reason \(KSA-10\)|Reasons for issuance/i.test(`${c} ${t}`),
    en: 'A credit or debit note must say why it was issued, and the reason is missing or invalid.',
    ar: 'يجب أن يوضح الإشعار الدائن أو المدين سبب إصداره، والسبب مفقود أو غير صالح.',
    who: 'you', fieldEn: 'The note’s “Reason” field.', fieldAr: 'حقل «السبب» في الإشعار.',
  },
  {
    id: 'original-ref',
    match: (c, t) => /BR-KSA-56\b|\bBR-55\b|BR-KSA-F-06-C22|billing reference|preceding invoice/i.test(`${c} ${t}`),
    en: 'A credit or debit note must point to the invoice it belongs to, and that reference is missing or invalid.',
    ar: 'يجب أن يشير الإشعار الدائن أو المدين إلى الفاتورة التي يتبع لها، وهذا المرجع مفقود أو غير صالح.',
    who: 'you', fieldEn: 'The original invoice number on the note.', fieldAr: 'رقم الفاتورة الأصلية في الإشعار.',
  },
  {
    id: 'seller-address',
    match: (c, t) => /BR-KSA-09\b|BR-KSA-37\b|BR-KSA-66\b|BR-KSA-F-06-C(4|5|6|7|8|9|10)\b|seller address|seller postal|seller.*building number/i.test(`${c} ${t}`),
    en: 'The company’s address breaks ZATCA’s rules. A building number needs 4 digits and a postal code needs 5 digits; street, district and city are required.',
    ar: 'عنوان الشركة يخالف قواعد الهيئة. رقم المبنى 4 أرقام والرمز البريدي 5 أرقام، والشارع والحي والمدينة مطلوبة.',
    who: 'you', fieldEn: 'Company settings → Address.', fieldAr: 'إعدادات الشركة ← العنوان.',
  },
  {
    id: 'buyer-address',
    match: (c, t) => /BR-KSA-63\b|BR-KSA-67\b|BR-KSA-10\b|BR-KSA-F-06-C(11|12|2[0-9])\b|buyer address|buyer postal|buyer.*building number/i.test(`${c} ${t}`),
    en: 'The customer’s address breaks ZATCA’s rules. A building number needs 4 digits and a postal code needs 5 digits; street, district and city are required for a Saudi customer.',
    ar: 'عنوان العميل يخالف قواعد الهيئة. رقم المبنى 4 أرقام والرمز البريدي 5 أرقام، والشارع والحي والمدينة مطلوبة للعميل السعودي.',
    who: 'you', fieldEn: 'Customer → Address (then issue a corrected invoice).', fieldAr: 'العميل ← العنوان (ثم أصدر فاتورة مصححة).',
  },
  {
    id: 'buyer-id',
    match: (c, t) => /BR-KSA-14\b|buyer identification|BR-KSA-49\b/i.test(`${c} ${t}`),
    en: 'The customer’s identification is missing or not in an accepted form (VAT number, commercial registration, national ID and so on).',
    ar: 'هوية العميل مفقودة أو بصيغة غير مقبولة (الرقم الضريبي أو السجل التجاري أو الهوية الوطنية وغيرها).',
    who: 'you', fieldEn: 'Customer → VAT number or other ID.', fieldAr: 'العميل ← الرقم الضريبي أو رقم الهوية.',
  },
  {
    id: 'late',
    match: (c, t) => /BR-KSA-98\b|within 24 hours/i.test(`${c} ${t}`),
    en: 'This simplified invoice reached ZATCA more than 24 hours after it was issued.',
    ar: 'وصلت هذه الفاتورة المبسطة إلى الهيئة بعد أكثر من 24 ساعة من إصدارها.',
    who: 'info', fieldEn: 'Keep ZATCA sending switched on so documents are reported on time.', fieldAr: 'أبقِ الإرسال إلى الهيئة يعمل حتى تُبلَّغ المستندات في وقتها.',
  },
  {
    id: 'rounding',
    match: (c, t) => /^BR-CO-|BR-KSA-EN16931|BR-DEC|BR-KSA-DEC|BR-S-0|BR-Z-0|BR-E-0|BR-KSA-51\b|BR-KSA-8[0-9]\b.*amount|rounded to two decimals|line amount with VAT/i.test(`${c} ${t}`),
    en: 'The totals or the VAT do not add up exactly to ZATCA’s rounding rules (amounts are rounded to 2 decimals).',
    ar: 'المجاميع أو الضريبة لا تتطابق تمامًا مع قواعد التقريب لدى الهيئة (تُقرَّب المبالغ إلى خانتين عشريتين).',
    who: 'you', fieldEn: 'The line prices, quantities and discounts. Issue a corrected invoice.', fieldAr: 'أسعار البنود والكميات والخصومات. أصدر فاتورة مصححة.',
  },
  {
    id: 'xsd',
    match: (c, t) => /xsd|schema validation|does not comply with UBL/i.test(`${c} ${t}`),
    en: 'The document is not built in the form ZATCA requires (structure error).',
    ar: 'المستند غير مبني بالصيغة التي تطلبها الهيئة (خطأ في الهيكل).',
    who: 'support', ...SUPPORT,
  },
  {
    id: 'qr',
    match: (c, t) => /qrcode|qr code/i.test(`${c} ${t}`),
    en: 'ZATCA could not validate the QR code on this document.',
    ar: 'لم تتمكن الهيئة من التحقق من رمز QR في هذا المستند.',
    who: 'support', ...SUPPORT,
  },
  {
    id: 'unauthorized',
    match: (c, t) => /unauthori[sz]ed|not authenticated|invalid credentials/i.test(`${c} ${t}`),
    en: 'ZATCA did not accept this company’s connection credentials.',
    ar: 'لم تقبل الهيئة بيانات اعتماد الربط الخاصة بهذه الشركة.',
    who: 'you', fieldEn: 'Settings → ZATCA: set up the connection again.', fieldAr: 'الإعدادات ← الزكاة والضريبة: أعد إعداد الربط.',
  },
];

export function explainMessage(m = {}) {
  const code = String(m.code || '');
  const original = String(m.message || '');
  const type = String(m.type || '').toUpperCase() || 'ERROR';
  const rule = RULES.find((r) => r.match(code, original, type));
  if (rule) {
    return { type, code, category: String(m.category || ''), original, id: rule.id, en: rule.en, ar: rule.ar, fieldEn: rule.fieldEn || '', fieldAr: rule.fieldAr || '', who: rule.who, sandbox: Boolean(rule.sandbox) };
  }
  const warn = type === 'WARNING';
  return {
    type, code, category: String(m.category || ''), original, id: 'other',
    en: warn ? 'ZATCA accepted the document with a warning. See ZATCA’s message below.' : 'ZATCA did not accept the document. See ZATCA’s message below.',
    ar: warn ? 'قبلت الهيئة المستند مع تحذير. راجع رسالة الهيئة أدناه.' : 'لم تقبل الهيئة المستند. راجع رسالة الهيئة أدناه.',
    fieldEn: '', fieldAr: '', who: warn ? 'info' : 'support', sandbox: false,
  };
}

export const explainAll = (list = []) => list.map(explainMessage);

// one short sentence for lists and the document header
export function headline(messages = []) {
  const first = messages.find((m) => m.type !== 'WARNING') || messages[0];
  return first ? { en: first.en, ar: first.ar } : { en: '', ar: '' };
}
