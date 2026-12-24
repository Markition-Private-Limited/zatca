import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData, INVOICE_TYPES } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import Dropdown from '../components/Dropdown.jsx';
import { Ar, Bi } from '../components/Bilingual.jsx';
import { IconPlus, IconTrash, IconPerson, IconItems } from '../components/icons.jsx';

const [STANDARD, SIMPLIFIED] = INVOICE_TYPES;
const WALK_IN = 'walk-in';
const TYPE_CARDS = [
  { value: STANDARD, en: 'Standard (B2B)', ar: 'قياسية (B2B)', hintEn: 'Business customer', hintAr: 'عميل منشأة' },
  { value: SIMPLIFIED, en: 'Simplified (B2C)', ar: 'مبسطة (B2C)', hintEn: 'Individual or walk-in customer', hintAr: 'عميل فرد أو عميل عابر' },
];

const newLine = () => ({ key: crypto.randomUUID(), itemId: '', qty: '1', unitPrice: '', discount: '' });
const money = (n) => `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const round = (n) => Math.round(n * 100) / 100;
const today = () => new Date().toLocaleDateString('en-CA'); // yyyy-mm-dd, local time

export default function NewInvoice() {
  const { user } = useAuth();
  const { customers, items, addInvoice, vatRate } = useDemoData();
  const navigate = useNavigate();
  const [type, setType] = useState(STANDARD);
  const [date, setDate] = useState(today);
  const [customerId, setCustomerId] = useState('');
  const [lines, setLines] = useState(() => [newLine()]);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [error, setError] = useState('');

  if (isViewer(user.role) || !user.company?.isProfileComplete) return <Navigate to="/invoices" replace />;

  const simplified = type === SIMPLIFIED;
  const choices = customers.filter((c) => (simplified ? c.type === 'B2C' : c.type !== 'B2C'));
  const customer = choices.find((c) => c.id === customerId);
  const catalog = items.filter((i) => !i.deleted);

  const rows = lines.map((line) => {
    const item = catalog.find((i) => i.id === line.itemId);
    const gross = Number(line.qty || 0) * Number(line.unitPrice || 0);
    const net = round(Math.max(gross - Number(line.discount || 0), 0));
    const vat = item ? round(net * vatRate(item.vatCategory)) : 0;
    return { ...line, item, gross, net, vat, total: net + vat };
  });
  const net = rows.reduce((sum, r) => sum + r.net, 0);
  const vat = rows.reduce((sum, r) => sum + r.vat, 0);

  const update = (key, changes) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const problem = () => {
    if (!date) return 'Choose the invoice date.';
    if (!customer && !(simplified && customerId === WALK_IN)) return 'Choose a customer.';
    if (rows.some((r) => !r.item)) return 'Choose an item on every line.';
    if (rows.some((r) => !(Number(r.qty) > 0))) return 'Quantity must be more than 0 on every line.';
    if (rows.some((r) => Number(r.unitPrice) < 0 || Number(r.discount) < 0)) return 'Price and discount cannot be negative.';
    if (rows.some((r) => Number(r.discount || 0) > r.gross)) return 'A discount cannot be more than its line amount.';
    return '';
  };

  const save = (status) => {
    const message = problem();
    if (message) return setError(message);
    addInvoice({
      type,
      customerName: customer ? customer.name : 'Walk-in customer',
      issueDate: new Date(`${date}T12:00:00`).toISOString(),
      status,
      amount: round(net + vat),
      lines: rows.map((r) => ({ itemId: r.itemId, description: r.item.name, qty: Number(r.qty), unitPrice: Number(r.unitPrice), discount: Number(r.discount || 0), vatCategory: r.item.vatCategory })),
      notes: notes.trim(),
      terms: terms.trim(),
    });
    navigate('/invoices');
  };

  return (
    <div className="content wide-content">
      <div className="inv-title">
        <h1 className="page-title">New invoice</h1>
        <p className="inv-title-ar"><Ar>فاتورة جديدة</Ar></p>
        <p>Fill in the details and issue the invoice.</p>
        <p><Ar>أدخل التفاصيل ثم أصدر الفاتورة.</Ar></p>
      </div>

      <form className="inv-layout" onSubmit={(e) => e.preventDefault()}>
        <div className="inv-main">
          <section className="card inv-card inv-details">
            <h2>Invoice details<Ar>تفاصيل الفاتورة</Ar></h2>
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
                options={[
                  ...(simplified ? [{ value: WALK_IN, label: <Bi en="Walk-in customer" ar="عميل عابر" /> }] : []),
                  ...choices.map((c) => ({ value: c.id, label: c.name })),
                ]}
              />
              {customer && (
                <small>
                  {[customer.vatNumber && `VAT ${customer.vatNumber}`, customer.address].filter(Boolean).join(' · ')}
                </small>
              )}
            </div>
          </section>

          <section className="card inv-card inv-items">
            <div className="inv-items-head">
              <h2>Items<Ar>الأصناف</Ar></h2>
              <p>
                Prices exclude VAT. VAT comes from each item.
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
                    options={catalog.map((i) => ({ value: i.id, label: i.name }))}
                  />
                </div>
                <label>
                  <span className="inv-cell-label">Qty</span>
                  <input type="number" min="0" step="any" aria-label="Quantity" value={r.qty} onChange={(e) => update(r.key, { qty: e.target.value })} />
                </label>
                <label>
                  <span className="inv-cell-label">Unit price</span>
                  <input type="number" min="0" step="0.01" aria-label="Unit price" placeholder="0.00" value={r.unitPrice} onChange={(e) => update(r.key, { unitPrice: e.target.value })} />
                </label>
                <label>
                  <span className="inv-cell-label">Discount</span>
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
            <h2>Notes and terms<Ar>الملاحظات والشروط</Ar></h2>
            <label className="inv-field">
              <Bi en="Notes" ar="ملاحظات" />
              <textarea rows={3} dir="auto" maxLength={1000} placeholder="Printed on the invoice / تُطبع على الفاتورة" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </label>
            <label className="inv-field">
              <Bi en="Terms and conditions" ar="الشروط والأحكام" />
              <textarea rows={3} dir="auto" maxLength={1000} placeholder="Printed on the invoice / تُطبع على الفاتورة" value={terms} onChange={(e) => setTerms(e.target.value)} />
            </label>
          </section>

          {error && <div className="error" role="alert">{error}</div>}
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
            {lines.length} {lines.length === 1 ? 'line' : 'lines'} · demo calculation, not a ZATCA-authoritative amount
            <Ar>عدد الأسطر: {lines.length}</Ar>
          </p>
        </aside>
      </form>
    </div>
  );
}
