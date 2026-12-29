// ZATCA's 5 reasons for a credit or debit note (Article 40(1) and Article 54(3) of the KSA VAT Regulations).
// Same wording as the server's constants/noteReasons.js (which the server checks against).
export const NOTE_REASONS = [
  { code: '1', en: 'Cancellation or suspension of the supply after its occurrence either wholly or partially', ar: 'تم إلغاء أو وقف التوريد بعد حدوثه أو اعتباره كلياً أو جزئياً' },
  { code: '2', en: 'In case of essential change or amendment in the supply, which leads to the change of the VAT due', ar: 'وجود تغيير أو تعديل جوهري في طبيعة التوريد بحيث يؤدي الى تغيير الضريبة المستحقة' },
  { code: '3', en: 'Amendment of the supply value which is pre-agreed upon between the supplier and consumer', ar: 'تم الاتفاق على تعديل قيمة التوريد مسبقاً' },
  { code: '4', en: 'In case of goods or services refund', ar: 'عند ترجيع السلع أو الخدمات' },
  { code: '5', en: 'In case of change in Seller’s or Buyer’s information', ar: 'عند التعديل على بيانات المورد أو المشتري' },
];
export const noteReason = (code) => NOTE_REASONS.find((r) => r.code === code);
