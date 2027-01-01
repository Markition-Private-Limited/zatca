import { useText } from '../context/LanguageContext.jsx';
import { useEffect, useRef, useState } from 'react';
import Modal from './Modal.jsx';
import Dropdown from './Dropdown.jsx';
import { FieldError } from './RecordStates.jsx';
import { Ar, Bi, CUSTOMER_KINDS, ID_TYPES, En, Message } from './Bilingual.jsx';
import { IconBuilding, IconPerson } from './icons.jsx';

const TYPES = [
  { value: 'business', icon: IconBuilding, ...CUSTOMER_KINDS.business, hintEn: 'Company — gets tax invoices', hintAr: 'شركة — تصدر لها فواتير ضريبية' },
  { value: 'individual', icon: IconPerson, ...CUSTOMER_KINDS.individual, hintEn: 'Person — gets simplified invoices', hintAr: 'شخص — تصدر له فواتير ضريبية مبسطة' },
];

const BLANK = {
  type: 'business', nameEn: '', nameAr: '', vatNumber: '', idType: 'CRN', idNumber: '', email: '', phone: '',
  buildingNumber: '', streetName: '', district: '', additionalNumber: '', city: '', postalCode: '',
};

const Label = ({ en, ar, required }) => (
  <span>
    <Bi en={en} ar={ar} />
    {required && <b className="required"> *</b>}
  </span>
);

const Help = ({ en, ar }) => (
  <small>
    <En>{en}</En>
    <Ar>{ar}</Ar>
  </small>
);

// onSave(values) returns a promise. When it is refused, the form stays open with everything typed,
// and what is wrong with each field is shown right under that field.
export default function CustomerModal({ customer, onClose, onSave }) {
  const t = useText();
  const formRef = useRef(null);
  const [form, setForm] = useState(() => {
    const values = Object.fromEntries(Object.keys(BLANK).map((k) => [k, customer?.[k] ?? BLANK[k]]));
    return { ...values, idType: values.idType || BLANK.idType }; // a record saved without an ID type shows the usual one
  });
  const [saving, setSaving] = useState(false);
  const [fields, setFields] = useState({}); // field name -> what is wrong with it
  const [problem, setProblem] = useState(''); // a refusal that belongs to no single field
  const business = form.type === 'business';

  const set = (key) => (e) => {
    setForm({ ...form, [key]: e.target.value });
    if (fields[key]) setFields(({ [key]: _gone, ...rest }) => rest);
  };
  // props for an input that can be marked wrong
  const field = (key) => ({
    id: `c-${key}`,
    'aria-invalid': fields[key] ? 'true' : undefined,
    'aria-describedby': fields[key] ? `c-${key}-err` : undefined,
    className: fields[key] ? 'invalid' : undefined,
  });
  const err = (key) => (fields[key] ? <FieldError id={`c-${key}-err`} text={fields[key]} /> : null);

  // after a refusal, take the user to the first field that needs attention
  useEffect(() => {
    formRef.current?.querySelector('[aria-invalid="true"]')?.focus();
  }, [fields]);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFields({});
    setProblem('');
    try {
      await onSave(Object.fromEntries(Object.keys(BLANK).map((key) => [key, form[key].trim()])));
      onClose();
    } catch (error) {
      const refused = error.data?.fields;
      setFields(refused || {});
      setProblem(error.message);
      setSaving(false);
    }
  };

  return (
    <Modal title={customer ? 'Edit customer' : 'Add customer'} titleAr={customer ? 'تعديل العميل' : 'إضافة عميل'} onClose={saving ? () => {} : onClose} wide>
      <form className="item-form customer-form" onSubmit={submit} noValidate ref={formRef}>
        <fieldset className="span-2 type-cards">
          <legend><Bi en="Customer type" ar="نوع العميل" /></legend>
          {TYPES.map(({ value, icon: Icon, en, ar, hintEn, hintAr }) => (
            <label key={value} className={form.type === value ? 'selected' : ''}>
              <input type="radio" name="type" value={value} checked={form.type === value} onChange={set('type')} />
              <span>
                <strong><Icon /> <Bi en={en} ar={ar} /></strong>
                <small><Bi en={hintEn} ar={hintAr} /></small>
              </span>
            </label>
          ))}
        </fieldset>

        <label>
          <Label en="Name (English)" ar="الاسم (بالإنجليزية)" required />
          <input {...field('nameEn')} maxLength={200} placeholder={t('e.g.', 'مثال: Al Noor Trading Co.')} value={form.nameEn} onChange={set('nameEn')} />
          {err('nameEn')}
        </label>
        <label>
          <Label en="Name (Arabic)" ar="الاسم (بالعربية)" />
          <input {...field('nameAr')} lang="ar" dir="rtl" maxLength={200} placeholder={t('الاسم بالعربي', 'Name in Arabic')} value={form.nameAr} onChange={set('nameAr')} />
          {err('nameAr') || <Help en="Shown on Arabic invoices." ar="يظهر في الفواتير العربية." />}
        </label>

        <label className="span-2">
          <Label en="VAT number" ar="الرقم الضريبي" required={business} />
          <input {...field('vatNumber')} inputMode="numeric" maxLength={15} placeholder="3XXXXXXXXXXXXX3" value={form.vatNumber} onChange={set('vatNumber')} />
          {err('vatNumber') || (business ? (
            <Help en="Required for a business. 15 digits, starts and ends with 3." ar="مطلوب للمنشآت. 15 رقمًا، يبدأ وينتهي بالرقم 3." />
          ) : (
            <Help en="Optional. If you enter one, it must be 15 digits, starting and ending with 3." ar="اختياري. وإذا أدخلته فيجب أن يتكون من 15 رقمًا، ويبدأ وينتهي بالرقم 3." />
          ))}
        </label>

        <div className="field">
          <Label en="Other ID type" ar="نوع الهوية الأخرى" />
          <Dropdown
            label="Other ID type"
            value={form.idType}
            onChange={(idType) => setForm({ ...form, idType })}
            options={ID_TYPES.map((t) => ({ value: t.value, label: <Bi en={t.en} ar={t.ar} /> }))}
          />
          {err('idType')}
        </div>
        <label>
          {form.idType === 'CRN' ? <Label en="CR number" ar="رقم السجل التجاري" /> : <Label en="Other ID number" ar="رقم الهوية الأخرى" />}
          <input {...field('idNumber')} maxLength={form.idType === 'CRN' ? 10 : 50} inputMode={form.idType === 'CRN' ? 'numeric' : undefined} placeholder={form.idType === 'CRN' ? t('Commercial registration number', 'رقم السجل التجاري') : ''} value={form.idNumber} onChange={set('idNumber')} />
          {err('idNumber') || (form.idType === 'CRN' && <Help en="Exactly 10 digits." ar="10 أرقام بالضبط." />)}
        </label>

        <label>
          <Label en="Email" ar="البريد الإلكتروني" />
          <input {...field('email')} type="email" maxLength={200} placeholder="name@company.com" value={form.email} onChange={set('email')} />
          {err('email')}
        </label>
        <label>
          <Label en="Phone" ar="الهاتف" />
          <input {...field('phone')} type="tel" maxLength={30} placeholder="+966 5X XXX XXXX" value={form.phone} onChange={set('phone')} />
          {err('phone')}
        </label>

        <div className="span-2 form-section">
          <En><h4>National address</h4></En>
          <Ar>العنوان الوطني</Ar>
          <Help
            en="A business customer needs the full national address for tax invoices."
            ar="يلزم إدخال العنوان الوطني كاملًا للعملاء من المنشآت لإصدار الفواتير الضريبية."
          />
        </div>

        <label>
          <Label en="Building number" ar="رقم المبنى" required={business} />
          <input {...field('buildingNumber')} inputMode="numeric" maxLength={4} placeholder={t('4 digits', 'أربعة أرقام')} value={form.buildingNumber} onChange={set('buildingNumber')} />
          {err('buildingNumber')}
        </label>
        <label>
          <Label en="Street" ar="الشارع" required={business} />
          <input {...field('streetName')} maxLength={100} placeholder={t('e.g. King Fahd Rd', 'مثال: طريق الملك فهد')} value={form.streetName} onChange={set('streetName')} />
          {err('streetName')}
        </label>
        <label>
          <Label en="District" ar="الحي" required={business} />
          <input {...field('district')} maxLength={100} placeholder={t('e.g. Al Olaya', 'مثال: العليا')} value={form.district} onChange={set('district')} />
          {err('district')}
        </label>
        <label>
          <Label en="Additional number (optional)" ar="الرقم الإضافي (اختياري)" />
          <input {...field('additionalNumber')} inputMode="numeric" maxLength={4} placeholder={t('4 digits', 'أربعة أرقام')} value={form.additionalNumber} onChange={set('additionalNumber')} />
          {err('additionalNumber')}
        </label>
        <label>
          <Label en="City" ar="المدينة" required={business} />
          <input {...field('city')} maxLength={100} placeholder={t('e.g. Riyadh', 'مثال: الرياض')} value={form.city} onChange={set('city')} />
          {err('city')}
        </label>
        <label>
          <Label en="Postal code" ar="الرمز البريدي" required={business} />
          <input {...field('postalCode')} inputMode="numeric" maxLength={5} placeholder={t('5 digits', 'خمسة أرقام')} value={form.postalCode} onChange={set('postalCode')} />
          {err('postalCode')}
        </label>

        {problem && (
          <div className="error span-2" role="alert"><Message text={problem} /></div>
        )}
        <div className="item-form-actions span-2">
          <button type="button" className="cancel" disabled={saving} onClick={onClose}>
            <Bi en="Cancel" ar="إلغاء" />
          </button>
          <button type="submit" className="save" disabled={saving}>
            {saving ? <Bi en="Saving…" ar="جارٍ الحفظ…" /> : customer ? <Bi en="Save changes" ar="حفظ التغييرات" /> : <Bi en="Add customer" ar="إضافة عميل" />}
          </button>
        </div>
      </form>
    </Modal>
  );
}
