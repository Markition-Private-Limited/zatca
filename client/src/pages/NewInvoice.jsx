import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData, INVOICE_TYPES } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import { addressOf, lineTotals, money, round } from '../invoicing.js';
import Dropdown from '../components/Dropdown.jsx';
import { useToast } from '../components/Toast.jsx';
import { Ar, Bi, BiLines, Message, En, Title } from '../components/Bilingual.jsx';
import { IconPlus, IconTrash, IconPerson, IconItems } from '../components/icons.jsx';

const [STANDARD, SIMPLIFIED] = INVOICE_TYPES;
const WALK_IN = { id: 'walk-in', type: 'B2C', name: 'Walk-in customer', nameAr: 'عميل عابر' };
const TYPE_CARDS = [
  { value: STANDARD, en: 'Standard (B2B)', ar: 'قياسية (B2B)', hintEn: 'Business customer', hintAr: 'عميل منشأة' },
  { value: SIMPLIFIED, en: 'Simplified (B2C)', ar: 'مبسطة (B2C)', hintEn: 'Individual or walk-in customer', hintAr: 'عميل فرد أو عميل عابر' },
];

const newLine = () => ({ key: crypto.randomUUID(), itemId: '', qty: '1', unitPrice: '', discount: '' });
const today = () => new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd, local time
// a customer or an item in the lists to choose from
const choice = ({ id, name, nameAr }) => ({ value: id, label: <BiLines en={name} ar={nameAr} /> });

export default function NewInvoice() {
  const t = useText();
  const { user } = useAuth();
  const { customers, items, addInvoice, vatRate } = useDemoData();
  const navigate = useNavigate();
  const toast = useToast();
  const [type, setType] = useState(STANDARD);
  const [date, setDate] = useState(today);
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState(() => [newLine()]);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [error, setError] = useState('');

  if (isViewer(user.role) || !user.company?.isProfileComplete) return <Navigate to="/invoices" replace />;

  const simplified = type === SIMPLIFIED;
  const saved = customers.filter((c) => !c.deleted && c.type === (simplified ? 'B2C' : 'B2B'));
  const choices = simplified ? [WALK_IN, ...saved] : saved;
  const customer = choices.find((c) => c.id === customerId);
  const customerHint = customer && [customer.vatNumber, addressOf(customer)].filter(Boolean).join(' · ');
  const catalog = items.filter((i) => !i.deleted);

  const rows = lines.map((line) => {
    const item = catalog.find((i) => i.id === line.itemId);
    const [qty, unitPrice, discount] = [line.qty, line.unitPrice, line.discount].map(Number);
    const gross = qty * unitPrice;
    // a discount that is still being typed never takes the line below zero
    return { ...line, item, gross, ...lineTotals({ qty, unitPrice, discount: Math.min(discount, gross), vatCategory: item?.vatCategory }) };
  });
  const net = rows.reduce((sum, r) => sum + r.net, 0);
  const vat = rows.reduce((sum, r) => sum + r.vat, 0);

  const update = (key, changes) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const problem = () => {
    if (!date) return 'Choose the invoice date.';
    if (!customer) return 'Choose a customer.';
    if (rows.some((r) => !r.item)) return 'Choose an item on every line.';
    if (rows.some((r) => !(Number(r.qty) > 0))) return 'Quantity must be more than 0 on every line.';
    if (rows.some((r) => Number(r.unitPrice) < 0 || Number(r.discount) < 0)) return 'Price and discount cannot be negative.';
    if (rows.some((r) => Number(r.discount || 0) > r.gross)) return 'A discount cannot be more than its line amount.';
    return '';
  };

  const save = (status) => {
    const message = problem();
    if (message) return setError(message);
    const { id, number } = addInvoice({
      type,
      customer,
      issueDate: new Date(`${date}T${new Date().toTimeString().slice(0, 8)}`).toISOString(), // the chosen day, at the time now
      status,
      amount: round(net + vat),
      lines: rows.map((r) => ({ itemId: r.itemId, description: r.item.name, descriptionAr: r.item.nameAr, qty: Number(r.qty), unitPrice: Number(r.unitPrice), discount: Number(r.discount || 0), vatCategory: r.item.vatCategory })),
      notes: notes.trim(),
      terms: terms.trim(),
    });
    toast(
      status === 'Draft'
        ? { en: 'Draft saved', ar: 'تم حفظ المسودة' }
        : { en: `Invoice ${number} created`, ar: `تم إنشاء الفاتورة ${number}` }
    );
    navigate(`/invoices/${id}`, { replace: true }); // so Back goes to the list, not to an empty form
  };

  return (
    <div className="content wide-content">
      <div className="inv-title">
        <Title en="New invoice" ar="فاتورة جديدة" arClass="inv-title-ar" />
        <En><p>Fill in the details and issue the invoice.</p></En>
        <p><Ar>أدخل التفاصيل ثم أصدر الفاتورة.</Ar></p>
      </div>

      <form className="inv-layout" onSubmit={(e) => e.preventDefault()}>
        <div className="inv-main">
          <section className="card inv-card inv-details">
            <h2><En>Invoice details</En><Ar>تفاصيل الفاتورة</Ar></h2>
            <div className="inv-top">
              <fieldset className="inv-types">
                <legend><Bi en="Invoice type" ar="نوع الفاتورة" /></legend>
                {TYPE_CARDS.map((t) => (
                  <label key={t.value} className={type === t.value ? 'selected' : ''}>
                    <input
                      type="radio"
                      name="type"
                      checked={type === t.value}
                      onChange={() => {
                        setType(t.value);
                        setCustomerId('');
                      }}
                    />
                    <strong><Bi en={t.en} ar={t.ar} /></strong>
                    <small><Bi en={t.hintEn} ar={t.hintAr} /></small>
                  </label>
                ))}
              </fieldset>
              <label className="inv-field">
                <span><Bi en="Invoice date" ar="تاريخ الفاتورة" /> <b className="required">*</b></span>
                <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
              </label>
            </div>

            <div className="inv-field">
              <span><Bi en="Customer" ar="العميل" /> <b className="required">*</b></span>
              <Dropdown
                label="Customer"
                icon={<IconPerson />}
                placeholder={<Bi en="Choose a customer" ar="اختر عميلًا" />}
                value={customerId}
                onChange={setCustomerId}
                options={choices.map(choice)}
              />
              {customerHint && <small>{customer.vatNumber && <Bi en="VAT" ar="الرقم الضريبي" />} {customerHint}</small>}
            </div>
          </section>

          <section className="card inv-card inv-items">
            <div className="inv-items-head">
              <h2><En>Items</En><Ar>الأصناف</Ar></h2>
              <p>
                <En>Prices exclude VAT. VAT comes from each item.</En>
                <Ar>الأسعار غير شاملة الضريبة. تُحدَّد الضريبة من كل صنف.</Ar>
              </p>
            </div>

            <div className="inv-line inv-line-head" aria-hidden="true">
              <Bi en="Item" ar="الصنف" />
              <Bi en="Qty" ar="الكمية" />
              <Bi en="Unit price (SAR, excl. VAT)" ar="سعر الوحدة" />
              <Bi en="Discount (SAR)" ar="الخصم" />
              <Bi en="VAT" ar="الضريبة" />
              <Bi en="Line total (incl. VAT)" ar="إجمالي السطر" />
              <span />
            </div>

            {rows.map((r, index) => (
              <div className="inv-line" key={r.key}>
                <div className="inv-cell-item">
                  <Dropdown
                    label={`Item, line ${index + 1}`}
                    icon={<IconItems />}
                    placeholder={<Bi en="Choose an item" ar="اختر صنفًا" />}
                    value={r.itemId}
                    onChange={(itemId) => update(r.key, { itemId, unitPrice: String(catalog.find((i) => i.id === itemId).price) })}
                    options={catalog.map(choice)}
                  />
                </div>
                <label>
                  <span className="inv-cell-label"><Bi en="Qty" ar="الكمية" /></span>
                  <input type="number" min="0" step="any" aria-label="Quantity" value={r.qty} onChange={(e) => update(r.key, { qty: e.target.value })} />
                </label>
                <label>
                  <span className="inv-cell-label"><Bi en="Unit price" ar="سعر الوحدة" /></span>
                  <input type="number" min="0" step="0.01" aria-label="Unit price" placeholder="0.00" value={r.unitPrice} onChange={(e) => update(r.key, { unitPrice: e.target.value })} />
                </label>
                <label>
                  <span className="inv-cell-label"><Bi en="Discount" ar="الخصم" /></span>
                  <input type="number" min="0" step="0.01" aria-label="Discount" placeholder="0.00" value={r.discount} onChange={(e) => update(r.key, { discount: e.target.value })} />
                </label>
                <span className="inv-vat">{r.item ? `${vatRate(r.item.vatCategory) * 100}%` : '—'}</span>
                <strong className="inv-total">{money(r.total)}</strong>
                <button
                  type="button"
                  className="inv-remove"
                  aria-label={`Remove line ${index + 1}`}
                  disabled={lines.length === 1}
                  onClick={() => setLines((prev) => prev.filter((l) => l.key !== r.key))}
                >
                  <IconTrash />
                </button>
              </div>
            ))}

            <button type="button" className="inv-add" onClick={() => setLines((prev) => [...prev, newLine()])}>
              <IconPlus /> <Bi en="Add line" ar="إضافة سطر" />
            </button>
          </section>

          <section className="card inv-card">
            <h2><En>Notes and terms</En><Ar>الملاحظات والشروط</Ar></h2>
            <label className="inv-field">
              <Bi en="Notes" ar="ملاحظات" />
              <textarea rows={3} dir="auto" maxLength={1000} placeholder={t('Printed on the invoice', 'تُطبع على الفاتورة')} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <label className="inv-field">
              <Bi en="Terms and conditions" ar="الشروط والأحكام" />
              <textarea rows={3} dir="auto" maxLength={1000} placeholder={t('Printed on the invoice', 'تُطبع على الفاتورة')} value={terms} onChange={(e) => setTerms(e.target.value)} />
            </label>
          </section>

          {error && <div className="error" role="alert"><Message text={error} /></div>}
          <div className="inv-actions">
            <button type="button" className="plain" onClick={() => navigate('/invoices')}>
              <Bi en="Cancel" ar="إلغاء" />
            </button>
            <button type="button" className="plain" onClick={() => save('Draft')}>
              <Bi en="Save draft" ar="حفظ كمسودة" />
            </button>
            <button type="button" onClick={() => save('Issued')}>
              <Bi en="Issue invoice" ar="إصدار الفاتورة" />
            </button>
          </div>
        </div>

        <aside className="card inv-card inv-totals">
          <h2><Bi en="Totals" ar="الإجماليات" /></h2>
          <dl>
            <div><dt><Bi en="Total excl. VAT" ar="الإجمالي غير شامل الضريبة" /></dt><dd>{money(net)}</dd></div>
            <div><dt><Bi en="VAT" ar="الضريبة" /></dt><dd>{money(vat)}</dd></div>
            <div className="grand"><dt><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></dt><dd>{money(net + vat)}</dd></div>
          </dl>
          <p>
            <En>{lines.length} {lines.length === 1 ? 'line' : 'lines'} · demo calculation, not a ZATCA-authoritative amount</En>
            <Ar>عدد الأسطر: {lines.length} · حساب تجريبي، وليس مبلغًا معتمدًا من هيئة الزكاة والضريبة والجمارك</Ar>
          </p>
        </aside>
      </form>
    </div>
  );
}
