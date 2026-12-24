import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { VAT_CATEGORIES } from '../context/DemoDataContext.jsx';
import Modal from './Modal.jsx';
import Dropdown from './Dropdown.jsx';
import { Ar, Bi, VAT_AR, CATEGORY_AR } from './Bilingual.jsx';

const CATEGORIES = Object.keys(CATEGORY_AR);
const BLANK = { name: '', nameAr: '', description: '', price: '', unit: '', vatCategory: VAT_CATEGORIES[0], code: '', category: CATEGORIES[0] };

export default function ItemModal({ item, onClose, onSave }) {
  const t = useText();
  const [form, setForm] = useState({ ...BLANK, ...item });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const action = item ? <Bi en="Save changes" ar="حفظ التغييرات" /> : <Bi en="Add item" ar="إضافة صنف" />;

  const submit = (e) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    onSave({ ...form, name: form.name.trim(), code: form.code.trim(), price: Number(form.price) });
    onClose();
  };

  return (
    <Modal title={item ? 'Edit item' : 'Add item'} titleAr={item ? 'تعديل الصنف' : 'إضافة صنف'} onClose={onClose} wide>
      <form className="item-form" onSubmit={submit}>
        <label>
          <span><Bi en="Name (English)" ar="الاسم (بالإنجليزية)" /> *</span>
          <input required maxLength={120} placeholder={t('e.g.', 'مثال: Consulting hour')} value={form.name} onChange={set('name')} />
        </label>
        <label>
          <span><Bi en="Name (Arabic)" ar="الاسم (بالعربية)" /></span>
          <input lang="ar" dir="rtl" maxLength={120} placeholder={t('اسم الصنف', 'Item name')} value={form.nameAr} onChange={set('nameAr')} />
        </label>
        <label className="span-2">
          <span><Bi en="Description" ar="الوصف" /></span>
          <textarea rows={2} dir="auto" maxLength={500} placeholder={t('Optional details shown under the item name', 'تفاصيل اختيارية تظهر تحت اسم الصنف')} value={form.description} onChange={set('description')} />
        </label>
        <label>
          <span><Bi en="Price (SAR, excl. VAT)" ar="السعر غير شامل الضريبة" /> *</span>
          <input required type="number" min="0" step="0.01" placeholder="0.00" value={form.price} onChange={set('price')} />
        </label>
        <label>
          <span><Bi en="Unit" ar="الوحدة" /></span>
          <input dir="auto" maxLength={40} placeholder={t('e.g. pcs, kg, hour', 'مثال: قطعة، كجم، ساعة')} value={form.unit} onChange={set('unit')} />
        </label>
        <label>
          <span><Bi en="Code" ar="الرمز" /></span>
          <input maxLength={40} placeholder={t('Automatic if blank', 'تلقائي إذا تُرك فارغًا')} value={form.code} onChange={set('code')} />
        </label>
        <div className="field">
          <span><Bi en="Category" ar="الفئة" /></span>
          <Dropdown
            label="Category"
            value={form.category}
            onChange={(category) => setForm({ ...form, category })}
            options={CATEGORIES.map((v) => ({ value: v, label: <Bi en={v} ar={CATEGORY_AR[v]} /> }))}
          />
        </div>
        <div className="field span-2">
          <span><Bi en="VAT category" ar="فئة الضريبة" /></span>
          <Dropdown
            label="VAT category"
            value={form.vatCategory}
            onChange={(vatCategory) => setForm({ ...form, vatCategory })}
            options={VAT_CATEGORIES.map((v) => ({ value: v, label: <Bi en={v} ar={VAT_AR[v]} /> }))}
          />
        </div>
        <div className="item-form-actions span-2">
          <button type="button" className="cancel" onClick={onClose}>
            <Bi en="Cancel" ar="إلغاء" />
          </button>
          <button type="submit" className="save">{action}</button>
        </div>
      </form>
    </Modal>
  );
}
