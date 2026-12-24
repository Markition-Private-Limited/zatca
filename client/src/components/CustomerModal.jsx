import { useState } from 'react';
import Modal from './Modal.jsx';
import Dropdown from './Dropdown.jsx';
import { Ar, Bi } from './Bilingual.jsx';
import { IconBuilding, IconPerson } from './icons.jsx';

const TYPES = [
  { value: 'B2B', icon: IconBuilding, en: 'Business (B2B)', ar: 'منشأة (B2B)', hintEn: 'Company — gets tax invoices', hintAr: 'شركة — تصدر لها فواتير ضريبية' },
  { value: 'B2C', icon: IconPerson, en: 'Individual (B2C)', ar: 'فرد (B2C)', hintEn: 'Person — gets simplified invoices', hintAr: 'شخص — تصدر له فواتير ضريبية مبسطة' },
];

// ZATCA "other buyer ID" schemes
const ID_TYPES = [
  { value: 'CRN', en: 'Commercial registration (CR)', ar: 'السجل التجاري' },
  { value: 'TIN', en: 'Tax identification number', ar: 'الرقم المميز' },
  { value: 'MOM', en: 'Momrah license', ar: 'رخصة البلدية' },
  { value: 'MLS', en: 'MHRSD license', ar: 'رخصة الموارد البشرية' },
  { value: '700', en: '700 number', ar: 'الرقم الموحد 700' },
  { value: 'SAG', en: 'MISA license', ar: 'رخصة الاستثمار' },
  { value: 'NAT', en: 'National ID', ar: 'الهوية الوطنية' },
  { value: 'GCC', en: 'GCC ID', ar: 'هوية خليجية' },
  { value: 'IQA', en: 'Iqama', ar: 'الإقامة' },
  { value: 'PAS', en: 'Passport', ar: 'جواز السفر' },
  { value: 'OTH', en: 'Other ID', ar: 'هوية أخرى' },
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
    {en}
    <Ar>{ar}</Ar>
  </small>
);

export default function CustomerModal({ onClose, onAdd }) {
  const [form, setForm] = useState(BLANK);
  const business = form.type === 'B2B';
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  // a business without a VAT number must give another ID
  const needsId = business && !form.vatNumber.trim();

  const submit = (e) => {
    e.preventDefault();
    const clean = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()]));
    if (!clean.name) return;
    const address = [[clean.buildingNumber, clean.street].filter(Boolean).join(' '), clean.district].filter(Boolean).join(', ');
    onAdd({ ...clean, address });
    onClose();
  };

  return (
    <Modal title="Add customer" subtitle={<Ar>إضافة عميل</Ar>} onClose={onClose} wide>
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
          <input required maxLength={120} placeholder="e.g. Al Noor Trading Co." value={form.name} onChange={set('name')} />
        </label>
        <label>
          <Label en="Name (Arabic)" ar="الاسم (بالعربية)" />
          <input lang="ar" dir="rtl" maxLength={120} placeholder="الاسم بالعربي" value={form.nameAr} onChange={set('nameAr')} />
          <Help en="Shown on Arabic invoices." ar="يظهر في الفواتير العربية." />
        </label>

        <label className="span-2">
          <Label en="VAT number" ar="الرقم الضريبي" />
          <input inputMode="numeric" maxLength={15} pattern="3[0-9]{13}3" title="15 digits, starting and ending with 3" placeholder="3XXXXXXXXXXXXX3" value={form.vatNumber} onChange={set('vatNumber')} />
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
            title={form.idType === 'CRN' ? 'A commercial registration number has 10 digits' : undefined}
            placeholder={form.idType === 'CRN' ? '10 digits' : ''}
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
          <h4>Address</h4>
          <Ar>العنوان</Ar>
          <Help
            en="Business customers need a full national address for tax invoices."
            ar="يلزم إدخال العنوان الوطني كاملًا للعملاء من المنشآت لإصدار الفواتير الضريبية."
          />
        </div>

        <label>
          <Label en="Building number" ar="رقم المبنى" required={business} />
          <input required={business} inputMode="numeric" maxLength={4} pattern="[0-9]{4}" title="4 digits" placeholder="4 digits" value={form.buildingNumber} onChange={set('buildingNumber')} />
        </label>
        <label>
          <Label en="Street" ar="الشارع" required={business} />
          <input required={business} maxLength={120} placeholder="e.g. King Fahd Road" value={form.street} onChange={set('street')} />
        </label>
        <label>
          <Label en="District" ar="الحي" required={business} />
          <input required={business} maxLength={80} placeholder="e.g. Al Olaya" value={form.district} onChange={set('district')} />
        </label>
        <label>
          <Label en="Additional number" ar="الرقم الإضافي" />
          <input inputMode="numeric" maxLength={4} pattern="[0-9]{4}" title="4 digits" placeholder="4 digits (optional)" value={form.additionalNumber} onChange={set('additionalNumber')} />
        </label>
        <label>
          <Label en="City" ar="المدينة" required={business} />
          <input required={business} maxLength={80} placeholder="e.g. Riyadh" value={form.city} onChange={set('city')} />
        </label>
        <label>
          <Label en="Postal code" ar="الرمز البريدي" required={business} />
          <input required={business} inputMode="numeric" maxLength={5} pattern="[0-9]{5}" title="5 digits" placeholder="5 digits" value={form.postalCode} onChange={set('postalCode')} />
        </label>

        <div className="item-form-actions span-2">
          <button type="button" className="cancel" onClick={onClose}>
            <Bi en="Cancel" ar="إلغاء" />
          </button>
          <button type="submit" className="save">
            <Bi en="Add customer" ar="إضافة عميل" />
          </button>
        </div>
      </form>
    </Modal>
  );
}
