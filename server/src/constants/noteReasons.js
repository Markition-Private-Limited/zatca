// The 5 reasons ZATCA allows for a credit or debit note (Article 40(1) and Article 54(3) of the KSA VAT Regulations).
// The English and Arabic wording is the wording ZATCA's own SDK samples put in the note (cbc:InstructionNote).
export const NOTE_REASONS = Object.freeze([
  { code: '1', en: 'Cancellation or suspension of the supply after its occurrence either wholly or partially', ar: 'تم إلغاء أو وقف التوريد بعد حدوثه أو اعتباره كلياً أو جزئياً' },
  { code: '2', en: 'In case of essential change or amendment in the supply, which leads to the change of the VAT due', ar: 'وجود تغيير أو تعديل جوهري في طبيعة التوريد بحيث يؤدي الى تغيير الضريبة المستحقة' },
  { code: '3', en: 'Amendment of the supply value which is pre-agreed upon between the supplier and consumer', ar: 'تم الاتفاق على تعديل قيمة التوريد مسبقاً' },
  { code: '4', en: 'In case of goods or services refund', ar: 'عند ترجيع السلع أو الخدمات' },
  { code: '5', en: 'In case of change in Seller’s or Buyer’s information', ar: 'عند التعديل على بيانات المورد أو المشتري' },
]);

export const NOTE_REASON_BY_CODE = new Map(NOTE_REASONS.map((r) => [r.code, r]));

export const MAX_REASON_DETAILS = 300;

// The text that goes into the XML (and is kept as the note's `reason`): English | Arabic, then the details if given.
export function reasonText(code, details = '') {
  const r = NOTE_REASON_BY_CODE.get(code);
  if (!r) return '';
  return `${r.en} | ${r.ar}${details ? ` | ${details}` : ''}`;
}
