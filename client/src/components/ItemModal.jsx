import { useLang, useText } from '../context/LanguageContext.jsx';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Dropdown from './Dropdown.jsx';
import { FieldError } from './RecordStates.jsx';
import { Ar, Bi, BiLines, CATEGORY_AR, En, Message, vatLabel } from './Bilingual.jsx';

const CATEGORIES = Object.keys(CATEGORY_AR);
const BLANK = {
  nameEn: '', nameAr: '', description: '', unitPrice: '', unit: '', code: '', category: CATEGORIES[0],
  vatCategory: 'standard', exemptionReasonCode: '',
};

const Help = ({ en, ar }) => (
  <small>
    <En>{en}</En>
    <Ar>{ar}</Ar>
  </small>
);

// the reason in the closed dropdown: its code and its wording, on one line
const ReasonShort = ({ reason }) => {
  const { lang } = useLang();
  return <span><bdi dir="ltr">{reason.code}</bdi> · {lang === 'ar' ? reason.ar : reason.en}</span>;
};

// vat: { standardRate, exemptionReasons } from the server. onSave(values) returns a promise; when it is refused,
// the form stays open with everything typed, and what is wrong with each field is shown right under that field.
export default function ItemModal({ item, vat, onClose, onSave }) {
  const t = useText();
  const formRef = useRef(null);
  const [form, setForm] = useState(() => ({
    ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, item?.[k] ?? BLANK[k]])),
    unitPrice: item ? String(item.unitPrice) : '',
  }));
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState({});
  const [problem, setProblem] = useState('');

  const clear = (...keys) => setFields((f) => Object.fromEntries(Object.entries(f).filter(([k]) => !keys.includes(k))));
  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value });
    clear(key);
  };
  const field = (key) => ({
    id: `i-${key}`,
    'aria-invalid': fields[key] ? 'true' : undefined,
    'aria-describedby': fields[key] ? `i-${key}-err` : undefined,
    className: fields[key] ? 'invalid' : undefined,
  });
  const err = (key) => (fields[key] ? <FieldError id={`i-${key}-err`} text={fields[key]} /> : null);

  useEffect(() => {
    formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [fields]);

  const reasons = vat.exemptionReasons.filter((r) => r.category === form.vatCategory);
  const reason = reasons.find((r) => r.code === form.exemptionReasonCode);
  const action = item ? <Bi en="Save changes" ar="حفظ التغييرات" /> : <Bi en="Add item" ar="إضافة صنف" />;

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    setProblem('');
    try {
      const values = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
      await onSave(values);
      onClose();
    } catch (error) {
      setFields(error.data?.fields || {});
      setProblem(error.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={item ? 'Edit item' : 'Add item'} titleAr={item ? 'تعديل الصنف' : 'إضافة صنف'} onClose={saving ? () => {} : onClose} wide>
      <form className="item-form" onSubmit={submit} noValidate ref={formRef}>
        <label>
          <span><Bi en="Name (English)" ar="الاسم (بالإنجليزية)" /> *</span>
          <input {...field('nameEn')} maxLength={200} placeholder={t('e.g.', 'مثال: Consulting hour')} value={form.nameEn} onChange={set('nameEn')} />
          {err('nameEn')}
        </label>
        <label>
          <span><Bi en="Name (Arabic)" ar="الاسم (بالعربية)" /></span>
          <input {...field('nameAr')} lang="ar" dir="rtl" maxLength={200} placeholder={t('اسم الصنف', 'Item name')} value={form.nameAr} onChange={set('nameAr')} />
          {err('nameAr')}
        </label>
        <label className="span-2">
          <span><Bi en="Description" ar="الوصف" /></span>
          <textarea {...field('description')} rows={2} dir="auto" maxLength={500} placeholder={t('Optional details shown under the item name', 'تفاصيل اختيارية تظهر تحت اسم الصنف')} value={form.description} onChange={set('description')} />
          {err('description')}
        </label>
        <label>
          <span><Bi en="Price (SAR, excl. VAT)" ar="السعر غير شامل الضريبة" /> *</span>
          <input {...field('unitPrice')} type="number" min="0" step="0.01" placeholder="0.00" value={form.unitPrice} onChange={set('unitPrice')} />
          {err('unitPrice')}
        </label>
        <label>
          <span><Bi en="Unit" ar="الوحدة" /></span>
          <input {...field('unit')} dir="auto" maxLength={30} placeholder={t('e.g. pcs, kg, hour', 'مثال: قطعة، كجم، ساعة')} value={form.unit} onChange={set('unit')} />
          {err('unit')}
        </label>
        <label>
          <span><Bi en="Code" ar="الرمز" /></span>
          <input {...field('code')} maxLength={50} placeholder={item ? '' : t('Automatic if blank', 'تلقائي إذا تُرك فارغًا')} value={form.code} onChange={set('code')} />
          {err('code') || <Help en="Must be different from your other items' codes." ar="يجب أن يختلف عن رموز أصنافك الأخرى." />}
        </label>
        <div className="field">
          <span><Bi en="Category" ar="الفئة" /></span>
          <Dropdown
            label="Category"
            value={form.category}
            onChange={(category) => setForm({ ...form, category })}
            options={CATEGORIES.map((v) => ({ value: v, label: <Bi en={v} ar={CATEGORY_AR[v]} /> }))}
          />
          {err('category')}
        </div>
        <div className="field span-2">
          <span><Bi en="VAT category" ar="فئة الضريبة" /> *</span>
          <Dropdown
            label="VAT category"
            value={form.vatCategory}
            onChange={(vatCategory) => {
              setForm({ ...form, vatCategory, exemptionReasonCode: '' }); // each category has its own reasons
              clear('vatCategory', 'exemptionReasonCode');
            }}
            options={['standard', 'zero_rated', 'exempt'].map((v) => ({ value: v, label: <Bi {...vatLabel(v, vat.standardRate)} /> }))}
          />
          {err('vatCategory')}
        </div>
        {form.vatCategory !== 'standard' && (
          <div className="field span-2">
            <span><Bi en="Exemption reason (ZATCA)" ar="سبب الإعفاء (هيئة الزكاة والضريبة والجمارك)" /> *</span>
            <Dropdown
              label="Exemption reason"
              placeholder={<Bi en="Choose the reason" ar="اختر السبب" />}
              value={form.exemptionReasonCode}
              onChange={(exemptionReasonCode) => {
                setForm({ ...form, exemptionReasonCode });
                clear('exemptionReasonCode');
              }}
              options={reasons.map((r) => ({
                value: r.code,
                short: <ReasonShort reason={r} />,
                label: (
                  <span className="reason-option">
                    <bdi dir="ltr" className="reason-code">{r.code}</bdi>
                    <BiLines en={r.en} ar={r.ar} />
                  </span>
                ),
              }))}
            />
            {err('exemptionReasonCode') || (reason ? (
              <small className="reason-detail"><BiLines en={reason.en} ar={reason.ar} /></small>
            ) : (
              <Help
                en="Required. These are the reasons in ZATCA's official list."
                ar="مطلوب. هذه هي الأسباب الواردة في القائمة الرسمية لهيئة الزكاة والضريبة والجمارك."
              />
            ))}
          </div>
        )}
        {problem && (
          <div className="error span-2" role="alert"><Message text={problem} /></div>
        )}
        <div className="item-form-actions span-2">
          <button type="button" className="cancel" disabled={saving} onClick={onClose}>
            <Bi en="Cancel" ar="إلغاء" />
          </button>
          <button type="submit" className="save" disabled={saving}>
            {saving ? <Bi en="Saving…" ar="جارٍ الحفظ…" /> : action}
          </button>
        </div>
      </form>
    </Modal>
  );
}
