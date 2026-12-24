import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import Modal from './Modal.jsx';
import Dropdown from './Dropdown.jsx';
import { Ar, Bi, CUSTOMER_TYPES, ID_TYPES, En } from './Bilingual.jsx';
import { IconBuilding, IconPerson } from './icons.jsx';

const TYPES = [
  { value: 'B2B', icon: IconBuilding, ...CUSTOMER_TYPES.B2B, hintEn: 'Company — gets tax invoices', hintAr: 'شركة — تصدر لها فواتير ضريبية' },
  { value: 'B2C', icon: IconPerson, ...CUSTOMER_TYPES.B2C, hintEn: 'Person — gets simplified invoices', hintAr: 'شخص — تصدر له فواتير ضريبية مبسطة' },
];

const BLANK = {
  type: 'B2B', name: '', nameAr: '', vatNumber: '', idType: 'CRN', idNumber: '', email: '', phone: '',
  buildingNumber: '', street: '', district: '', additionalNumber: '', city: '', postalCode: '',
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

export default function CustomerModal({ customer, onClose, onSave }) {
  const t = useText();
  const [form, setForm] = useState({ ...BLANK, ...customer });
  const business = form.type === 'B2B';
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // a business without a VAT number must give another ID
  const needsId = business && !form.vatNumber.trim();

  const submit = (e) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.keys(BLANK).map((key) => [key, form[key].trim()]));
    if (!clean.name) return;
    onSave(clean);
    onClose();
  };

  return (
    <Modal title={customer ? 'Edit customer' : 'Add customer'} titleAr={customer ? 'تعديل العميل' : 'إضافة عميل'} onClose={onClose} wide>
      <form className="item-form customer-form" onSubmit={submit}>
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
          <input required maxLength={120} placeholder={t('e.g.', 'مثال: Al Noor Trading Co.')} value={form.name} onChange={set('name')} />
        </label>
        <label>
          <Label en="Name (Arabic)" ar="الاسم (بالعربية)" />
          <input lang="ar" dir="rtl" maxLength={120} placeholder={t('الاسم بالعربي', 'Name in Arabic')} value={form.nameAr} onChange={set('nameAr')} />
          <Help en="Shown on Arabic invoices." ar="يظهر في الفواتير العربية." />
        </label>

        <label className="span-2">
          <Label en="VAT number" ar="الرقم الضريبي" />
          <input inputMode="numeric" maxLength={15} pattern="3[0-9]{13}3" title={t('15 digits, starting and ending with 3', 'يتكون من 15 رقمًا، ويبدأ وينتهي بالرقم 3')} placeholder="3XXXXXXXXXXXXX3" value={form.vatNumber} onChange={set('vatNumber')} />
          <Help
            en="15 digits, starts and ends with 3. If the customer has no VAT number, enter their CR or another ID below."
            ar="15 رقمًا، يبدأ وينتهي بالرقم 3. إذا لم يكن لدى العميل رقم ضريبي، أدخل رقم السجل التجاري أو رقم هوية آخر أدناه."
          />
        </label>

        <div className="field">
          <Label en="Other ID type" ar="نوع الهوية الأخرى" />
          <Dropdown
            label="Other ID type"
            value={form.idType}
            onChange={(idType) => setForm({ ...form, idType })}
            options={ID_TYPES.map((t) => ({ value: t.value, label: <Bi en={t.en} ar={t.ar} /> }))}
          />
        </div>
        <label>
          <Label en="Other ID number" ar="رقم الهوية الأخرى" required={needsId} />
          <input
            required={needsId}
            maxLength={20}
            pattern={form.idType === 'CRN' ? '[0-9]{10}' : undefined}
            title={form.idType === 'CRN' ? t('A commercial registration number has 10 digits', 'يتكون رقم السجل التجاري من 10 أرقام') : undefined}
            placeholder={form.idType === 'CRN' ? t('10 digits', 'عشرة أرقام') : ''}
            value={form.idNumber}
            onChange={set('idNumber')}
          />
          <Help en="Optional when the VAT number is filled in." ar="اختياري عند إدخال الرقم الضريبي." />
        </label>

        <label>
          <Label en="Email" ar="البريد الإلكتروني" />
          <input type="email" placeholder="name@company.com" value={form.email} onChange={set('email')} />
        </label>
        <label>
          <Label en="Phone" ar="الهاتف" />
          <input type="tel" maxLength={20} placeholder="+966 5X XXX XXXX" value={form.phone} onChange={set('phone')} />
        </label>

        <div className="span-2 form-section">
          <En><h4>Address</h4></En>
          <Ar>العنوان</Ar>
          <Help
            en="Business customers need a full national address for tax invoices."
            ar="يلزم إدخال العنوان الوطني كاملًا للعملاء من المنشآت لإصدار الفواتير الضريبية."
          />
        </div>

        <label>
          <Label en="Building number" ar="رقم المبنى" required={business} />
          <input required={business} inputMode="numeric" maxLength={4} pattern="[0-9]{4}" title={t('4 digits', 'أربعة أرقام')} placeholder={t('4 digits', 'أربعة أرقام')} value={form.buildingNumber} onChange={set('buildingNumber')} />
        </label>
        <label>
          <Label en="Street" ar="الشارع" required={business} />
          <input required={business} maxLength={120} placeholder={t('e.g. King Fahd Rd', 'مثال: طريق الملك فهد')} value={form.street} onChange={set('street')} />
        </label>
        <label>
          <Label en="District" ar="الحي" required={business} />
          <input required={business} maxLength={80} placeholder={t('e.g. Al Olaya', 'مثال: العليا')} value={form.district} onChange={set('district')} />
        </label>
        <label>
          <Label en="Additional number" ar="الرقم الإضافي" />
          <input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" title={t('4 digits', 'أربعة أرقام')} placeholder={t('4 digits (optional)', 'أربعة أرقام (اختياري)')} value={form.additionalNumber} onChange={set('additionalNumber')} />
        </label>
        <label>
          <Label en="City" ar="المدينة" required={business} />
          <input required={business} maxLength={80} placeholder={t('e.g. Riyadh', 'مثال: الرياض')} value={form.city} onChange={set('city')} />
        </label>
        <label>
          <Label en="Postal code" ar="الرمز البريدي" required={business} />
          <input required={business} inputMode="numeric" maxLength={5} pattern="[0-9]{5}" title={t('5 digits', 'خمسة أرقام')} placeholder={t('5 digits', 'خمسة أرقام')} value={form.postalCode} onChange={set('postalCode')} />
        </label>

        <div className="item-form-actions span-2">
          <button type="button" className="cancel" onClick={onClose}>
            <Bi en="Cancel" ar="إلغاء" />
          </button>
          <button type="submit" className="save">
            {customer ? <Bi en="Save changes" ar="حفظ التغييرات" /> : <Bi en="Add customer" ar="إضافة عميل" />}
          </button>
        </div>
      </form>
    </Modal>
  );
}
