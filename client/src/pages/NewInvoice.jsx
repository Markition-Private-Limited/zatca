// The invoice form for signed-in companies: new invoices, and the editing of drafts (/invoices/:id/edit).
// What is typed here is only a preview of the totals. The server works out the real figures when the invoice is saved
// or issued, and the screens afterwards show those.
import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useText } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useVat } from '../context/VatContext.jsx';
import { api } from '../api/client.js';
import { useLoad } from '../data/useLoad.js';
import { usePicker } from '../data/usePicker.js';
import { previewLine, previewTotals, sar } from '../data/invoiceFormat.js';
import { isViewer } from '../access.js';
import Dropdown from '../components/Dropdown.jsx';
import { useToast } from '../components/Toast.jsx';
import { ErrorState, FieldError, LoadingState } from '../components/RecordStates.jsx';
import { Ar, Bi, BiLines, En, Message, Name, Title, vatLabel } from '../components/Bilingual.jsx';
import { IconItems, IconPerson, IconPlus, IconTrash } from '../components/icons.jsx';

const TYPE_CARDS = [
  { value: 'standard', en: 'Standard (B2B)', ar: 'قياسية (B2B)', hintEn: 'Business customer', hintAr: 'عميل منشأة' },
  { value: 'simplified', en: 'Simplified (B2C)', ar: 'مبسطة (B2C)', hintEn: 'Individual or walk-in customer', hintAr: 'عميل فرد أو عميل عابر' },
];
const CATEGORIES = ['standard', 'zero_rated', 'exempt'];
const CUSTOM = '__custom';

const newLine = () => ({ key: crypto.randomUUID(), itemId: '', custom: false, nameEn: '', nameAr: '', unit: '', quantity: '1', unitPrice: '', discount: '', vatCategory: 'standard', exemptionReasonCode: '' });
const EMPTY_BUYER = { nameEn: '', nameAr: '', vatNumber: '', buildingNumber: '', streetName: '', district: '', city: '', postalCode: '', additionalNumber: '' };
const ADDRESS = [
  ['buildingNumber', 'Building number', 'رقم المبنى', '4 digits'],
  ['streetName', 'Street', 'الشارع'],
  ['district', 'District', 'الحي'],
  ['city', 'City', 'المدينة'],
  ['postalCode', 'Postal code', 'الرمز البريدي', '5 digits'],
  ['additionalNumber', 'Additional number', 'الرقم الإضافي', '4 digits'],
];

const customerLabel = (c) => <BiLines en={c.nameEn || c.nameAr} ar={c.nameAr} />;
const itemLabel = (i) => <BiLines en={`${i.nameEn || i.nameAr}${i.code ? ` · ${i.code}` : ''}`} ar={i.nameAr} />;

// Turns a saved draft back into what the form holds
function fromDraft(inv) {
  const b = inv.buyer || {};
  const a = b.address || {};
  return {
    type: inv.invoiceType,
    buyerMode: inv.customerId ? 'saved' : b.nameEn || b.nameAr || b.vatNumber ? 'manual' : 'none',
    customer: inv.customerId ? { id: String(inv.customerId), nameEn: b.nameEn, nameAr: b.nameAr, vatNumber: b.vatNumber, ...a } : null,
    buyer: { nameEn: b.nameEn || '', nameAr: b.nameAr || '', vatNumber: b.vatNumber || '', buildingNumber: a.buildingNumber || '', streetName: a.streetName || '', district: a.district || '', city: a.city || '', postalCode: a.postalCode || '', additionalNumber: a.additionalNumber || '' },
    lines: inv.lines.map((l) => ({
      key: crypto.randomUUID(),
      itemId: l.itemId ? String(l.itemId) : '',
      custom: !l.itemId,
      item: l.itemId ? { id: String(l.itemId), nameEn: l.nameEn, nameAr: l.nameAr } : null,
      nameEn: l.nameEn || '',
      nameAr: l.nameAr || '',
      unit: l.unit || '',
      quantity: String(l.quantity),
      unitPrice: String(l.unitPrice),
      discount: l.discount ? String(l.discount) : '',
      vatCategory: l.vatCategory,
      exemptionReasonCode: l.exemptionReasonCode || '',
    })),
    reference: inv.reference || '',
    notes: inv.notes || '',
  };
}

export default function NewInvoice() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const correct = params.get('correct'); // a rejected invoice to correct: the form starts filled in from it
  const draft = useLoad(() => (id ? api.getInvoice(id) : Promise.resolve(null)), [id]);
  const fix = useLoad(() => (correct && !id ? api.getCorrection(correct) : Promise.resolve(null)), [correct, id]);
  if (correct && !id && fix.status === 'loading') return <div className="content wide-content"><LoadingState noun={{ en: 'the rejected invoice', ar: 'الفاتورة المرفوضة' }} /></div>;
  if (correct && !id && fix.status === 'error') {
    return (
      <div className="content wide-content">
        <ErrorState noun={{ en: 'the rejected invoice', ar: 'الفاتورة المرفوضة' }} error={fix.error} onRetry={fix.reload} />
      </div>
    );
  }
  if (id && draft.status === 'loading') return <div className="content wide-content"><LoadingState noun={{ en: 'the draft', ar: 'المسودة' }} /></div>;
  if (id && draft.status === 'error') {
    return (
      <div className="content wide-content">
        <ErrorState noun={{ en: 'the draft', ar: 'المسودة' }} error={draft.error} onRetry={draft.reload} />
      </div>
    );
  }
  if (id && draft.data.invoice.status !== 'draft') return <Navigate to={`/invoices/${id}`} replace />;
  return <InvoiceForm existing={draft.data?.invoice} correction={fix.data} />;
}

function InvoiceForm({ existing, correction }) {
  const t = useText();
  const { user } = useAuth();
  const { vat } = useVat();
  const navigate = useNavigate();
  const toast = useToast();
  const start = existing ? fromDraft(existing) : correction ? fromDraft(correction) : null;

  const [type, setType] = useState(start?.type || (user.role === 'cashier' ? 'simplified' : 'standard'));
  const [buyerMode, setBuyerMode] = useState(start?.buyerMode || (type === 'standard' ? 'saved' : 'none'));
  const [customer, setCustomer] = useState(start?.customer || null);
  const [buyer, setBuyer] = useState(start?.buyer || EMPTY_BUYER);
  const [lines, setLines] = useState(start?.lines || [newLine()]);
  const [reference, setReference] = useState(start?.reference || '');
  const [notes, setNotes] = useState(start?.notes || '');
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState(null); // a refusal that belongs to no field
  const [busy, setBusy] = useState(false);

  const simplified = type === 'simplified';
  const customers = usePicker((q) => api.pickCustomers(q, simplified ? '' : 'business'), 'customers', type);
  const items = usePicker((q) => api.pickItems(q), 'items', '');
  const reasons = vat?.exemptionReasons || [];
  const rate = vat?.standardRate ?? 15;

  // after a refusal the screen scrolls to the first field that needs attention
  useEffect(() => {
    if (Object.keys(errors).length) document.querySelector('.field-error')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [errors]);

  if (isViewer(user.role)) return <Navigate to="/invoices" replace />;
  if (!user.company.isProfileComplete || user.company.isTrialActive === false) return <Navigate to="/invoices" replace />;

  const fieldError = (key) => errors[key];
  const clear = (...keys) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.includes(k))));
  const update = (key, changes) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`lines.${lines.findIndex((l) => l.key === key)}.`))));
  };
  const setBuyerField = (field, value) => {
    setBuyer((b) => ({ ...b, [field]: value }));
    clear(`buyer.${field}`, `buyer.address.${field}`);
  };

  const totals = previewTotals(lines, rate);

  const chooseType = (next) => {
    setType(next);
    setCustomer(null);
    setErrors({});
    setBuyerMode(next === 'standard' ? 'saved' : 'none');
  };

  const chooseItem = (line, value, option) => {
    if (value === CUSTOM) return update(line.key, { itemId: '', custom: true, item: null });
    const item = option.record;
    update(line.key, {
      itemId: item.id,
      item,
      custom: false,
      nameEn: item.nameEn,
      nameAr: item.nameAr,
      unit: item.unit || '',
      unitPrice: String(item.unitPrice),
      vatCategory: item.vatCategory,
      exemptionReasonCode: item.exemptionReasonCode || '',
    });
  };

  const body = () => ({
    invoiceType: type,
    reference: reference.trim(),
    notes: notes.trim(),
    ...(buyerMode === 'saved' && customer ? { customerId: customer.id } : {}),
    ...(buyerMode === 'manual'
      ? {
          buyer: {
            nameEn: buyer.nameEn,
            nameAr: buyer.nameAr,
            vatNumber: buyer.vatNumber,
            address: Object.fromEntries(ADDRESS.map(([f]) => [f, buyer[f]])),
          },
        }
      : {}),
    lines: lines.map((l) => ({
      itemId: l.itemId || undefined,
      nameEn: l.nameEn,
      nameAr: l.nameAr,
      unit: l.unit,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discount: l.discount,
      vatCategory: l.vatCategory,
      exemptionReasonCode: l.vatCategory === 'standard' ? '' : l.exemptionReasonCode,
    })),
  });

  const save = async (issue) => {
    if (busy) return;
    setFailure(null);
    if (type === 'standard' && buyerMode === 'saved' && !customer) {
      setErrors({ customerId: 'Choose a customer, or enter the buyer’s details.' });
      return;
    }
    setBusy(true);
    try {
      const payload = { ...body(), ...(issue ? { issue: true } : {}), ...(correction && !existing ? { correctionOf: correction.from.id } : {}) };
      const { invoice } = existing ? await api.updateInvoice(existing.id, payload) : await api.createInvoice(payload);
      setErrors({});
      toast(
        issue
          ? { en: `Invoice ${invoice.number} issued`, ar: `تم إصدار الفاتورة ${invoice.number}` }
          : { en: 'Draft saved', ar: 'تم حفظ المسودة' }
      );
      navigate(`/invoices/${invoice.id}`, { replace: true });
    } catch (err) {
      setBusy(false);
      if (err.data?.fields) {
        setErrors(err.data.fields);
        setFailure({ message: err.message });
      } else {
        setFailure({ message: err.message, code: err.data?.code });
      }
    }
  };

  const customerHint = customer && [customer.vatNumber, [customer.buildingNumber, customer.streetName, customer.district, customer.city].filter(Boolean).join(' ')].filter(Boolean).join(' · ');

  return (
    <div className="content wide-content">
      <div className="inv-title">
        <Title en={existing ? 'Edit draft' : correction ? 'Corrected invoice' : 'New invoice'} ar={existing ? 'تعديل المسودة' : correction ? 'فاتورة مصححة' : 'فاتورة جديدة'} arClass="inv-title-ar" />
        {correction && !existing && (
          <p className="muted">
            <BiLines en={`Filled in from ${correction.from.number}, which ZATCA rejected. Fix what ZATCA asked for, then issue. This is a brand-new invoice with its own number.`} ar={`معبأة من ${correction.from.number} التي رفضتها الهيئة. صحّح ما طلبته الهيئة ثم أصدر. هذه فاتورة جديدة برقم خاص بها.`} />
          </p>
        )}
        <En><p>Fill in the details and issue the invoice.</p></En>
        <p><Ar>أدخل التفاصيل ثم أصدر الفاتورة.</Ar></p>
      </div>

      <form className="inv-layout" onSubmit={(e) => e.preventDefault()} noValidate>
        <div className="inv-main">
          <section className="card inv-card inv-details">
            <h2><En>Invoice details</En><Ar>تفاصيل الفاتورة</Ar></h2>
            <div className="inv-top">
              <fieldset className="inv-types">
                <legend><Bi en="Invoice type" ar="نوع الفاتورة" /></legend>
                {TYPE_CARDS.map((c) => (
                  <label key={c.value} className={type === c.value ? 'selected' : ''}>
                    <input type="radio" name="type" checked={type === c.value} onChange={() => chooseType(c.value)} />
                    <strong><Bi en={c.en} ar={c.ar} /></strong>
                    <small><Bi en={c.hintEn} ar={c.hintAr} /></small>
                  </label>
                ))}
              </fieldset>
              <label className="inv-field">
                <span><Bi en="Reference (optional)" ar="المرجع (اختياري)" /></span>
                <input type="text" dir="auto" maxLength={100} placeholder={t('PO number or similar', 'رقم أمر الشراء أو ما شابه')} value={reference} onChange={(e) => { setReference(e.target.value); clear('reference'); }} />
                <FieldError text={fieldError('reference')} />
              </label>
            </div>

            <div className="inv-field">
              <span><Bi en="Customer" ar="العميل" /> {!simplified && <b className="required">*</b>}</span>
              <div className="buyer-modes" role="radiogroup" aria-label="Customer">
                <button type="button" role="radio" aria-checked={buyerMode === 'saved'} className={buyerMode === 'saved' ? 'on' : ''} onClick={() => { setBuyerMode('saved'); setErrors({}); }}>
                  <Bi en="Saved customer" ar="عميل محفوظ" />
                </button>
                <button type="button" role="radio" aria-checked={buyerMode === 'manual'} className={buyerMode === 'manual' ? 'on' : ''} onClick={() => { setBuyerMode('manual'); setErrors({}); }}>
                  <Bi en="Enter details" ar="إدخال البيانات" />
                </button>
                {simplified && (
                  <button type="button" role="radio" aria-checked={buyerMode === 'none'} className={buyerMode === 'none' ? 'on' : ''} onClick={() => { setBuyerMode('none'); setErrors({}); }}>
                    <Bi en="Walk-in" ar="عميل عابر" />
                  </button>
                )}
              </div>

              {buyerMode === 'saved' && (
                <>
                  <Dropdown
                    label="Customer"
                    icon={<IconPerson />}
                    placeholder={<Bi en="Choose a customer" ar="اختر عميلًا" />}
                    value={customer?.id ?? ''}
                    onChange={(_v, option) => { setCustomer(option.record); clear('customerId'); }}
                    options={customers.records.map((c) => ({ value: c.id, label: customerLabel(c), record: c }))}
                    current={customer && { value: customer.id, label: customerLabel(customer), record: customer }}
                    onSearch={customers.search}
                  />
                  {customers.status === 'error' && (
                    <small className="field-error" role="alert">
                      <Message text={customers.error.message} /> <button type="button" className="inline-retry" onClick={customers.retry}><Bi en="Try again" ar="إعادة المحاولة" /></button>
                    </small>
                  )}
                  <FieldError text={fieldError('customerId')} />
                  {customerHint && <small>{customer.vatNumber && <Bi en="VAT" ar="الرقم الضريبي" />} {customerHint}</small>}
                  {customers.status === 'ready' && customers.records.length === 0 && (
                    <small><Bi en="No saved customers match. Use “Enter details” to type the buyer in." ar="لا يوجد عملاء محفوظون مطابقون. استخدم «إدخال البيانات» لكتابة بيانات المشتري." /></small>
                  )}
                </>
              )}

              {buyerMode === 'manual' && (
                <div className="buyer-grid">
                  <label className="inv-field">
                    <span><Bi en="Name (English)" ar="الاسم (بالإنجليزية)" /> {!simplified && <b className="required">*</b>}</span>
                    <input type="text" maxLength={200} value={buyer.nameEn} onChange={(e) => setBuyerField('nameEn', e.target.value)} />
                    <FieldError text={fieldError('buyer.nameEn')} />
                  </label>
                  <label className="inv-field">
                    <span><Bi en="Name (Arabic)" ar="الاسم (بالعربية)" /></span>
                    <input type="text" dir="rtl" maxLength={200} value={buyer.nameAr} onChange={(e) => setBuyerField('nameAr', e.target.value)} />
                  </label>
                  <label className="inv-field">
                    <span><Bi en="VAT number" ar="الرقم الضريبي" /> {!simplified && <b className="required">*</b>}</span>
                    <input type="text" inputMode="numeric" maxLength={15} placeholder="3XXXXXXXXXXXXX3" value={buyer.vatNumber} onChange={(e) => setBuyerField('vatNumber', e.target.value)} />
                    <FieldError text={fieldError('buyer.vatNumber')} />
                  </label>
                  {!simplified &&
                    ADDRESS.map(([field, en, ar, hint]) => (
                      <label className="inv-field" key={field}>
                        <span><Bi en={en} ar={ar} /> <b className="required">*</b></span>
                        <input type="text" inputMode={hint ? 'numeric' : 'text'} placeholder={hint ? t(hint, hint.replace('digits', 'أرقام')) : ''} value={buyer[field]} onChange={(e) => setBuyerField(field, e.target.value)} />
                        <FieldError text={fieldError(`buyer.address.${field}`)} />
                      </label>
                    ))}
                </div>
              )}
              {buyerMode === 'none' && (
                <small><Bi en="No buyer is printed on the invoice." ar="لن تُطبع بيانات المشتري على الفاتورة." /></small>
              )}
            </div>
          </section>

          <section className="card inv-card inv-items">
            <div className="inv-items-head">
              <h2><En>Items</En><Ar>الأصناف</Ar></h2>
              <p>
                <En>Prices exclude VAT. Discounts are in SAR.</En>
                <Ar>الأسعار غير شاملة الضريبة. الخصومات بالريال.</Ar>
              </p>
            </div>
            <FieldError text={fieldError('lines')} />

            <div className="inv-line inv-line-head" aria-hidden="true">
              <Bi en="Item" ar="الصنف" />
              <Bi en="Qty" ar="الكمية" />
              <Bi en="Unit price (SAR, excl. VAT)" ar="سعر الوحدة" />
              <Bi en="Discount (SAR)" ar="الخصم" />
              <Bi en="VAT" ar="الضريبة" />
              <Bi en="Line total (incl. VAT)" ar="إجمالي السطر" />
              <span />
            </div>

            {lines.map((l, index) => {
              const p = previewLine(l, rate);
              const e = (f) => fieldError(`lines.${index}.${f}`);
              const reasonChoices = reasons.filter((r) => r.category === l.vatCategory);
              return (
                <div className="inv-line-group" key={l.key}>
                  <div className="inv-line">
                    <div className="inv-cell-item">
                      <Dropdown
                        label={`Item, line ${index + 1}`}
                        icon={<IconItems />}
                        placeholder={<Bi en="Choose an item" ar="اختر صنفًا" />}
                        value={l.custom ? CUSTOM : l.itemId}
                        onChange={(v, option) => chooseItem(l, v, option)}
                        options={[
                          { value: CUSTOM, label: <Bi en="Type an item by hand" ar="كتابة صنف يدويًا" /> },
                          ...items.records.map((i) => ({ value: i.id, label: itemLabel(i), record: i })),
                        ]}
                        current={l.item && { value: l.itemId, label: itemLabel(l.item), record: l.item }}
                        onSearch={items.search}
                      />
                      {items.status === 'error' && (
                        <small className="field-error" role="alert">
                          <Message text={items.error.message} /> <button type="button" className="inline-retry" onClick={items.retry}><Bi en="Try again" ar="إعادة المحاولة" /></button>
                        </small>
                      )}
                      <FieldError text={e('itemId')} />
                    </div>
                    <label>
                      <span className="inv-cell-label"><Bi en="Qty" ar="الكمية" /></span>
                      <input type="number" min="0" step="any" inputMode="decimal" aria-label="Quantity" value={l.quantity} onChange={(ev) => update(l.key, { quantity: ev.target.value })} />
                      <FieldError text={e('quantity')} />
                    </label>
                    <label>
                      <span className="inv-cell-label"><Bi en="Unit price" ar="سعر الوحدة" /></span>
                      <input type="number" min="0" step="0.01" inputMode="decimal" aria-label="Unit price" placeholder="0.00" value={l.unitPrice} onChange={(ev) => update(l.key, { unitPrice: ev.target.value })} />
                      <FieldError text={e('unitPrice')} />
                    </label>
                    <label>
                      <span className="inv-cell-label"><Bi en="Discount" ar="الخصم" /></span>
                      <input type="number" min="0" step="0.01" inputMode="decimal" aria-label="Discount" placeholder="0.00" value={l.discount} onChange={(ev) => update(l.key, { discount: ev.target.value })} />
                      <FieldError text={e('discount')} />
                    </label>
                    <span className="inv-vat">{l.vatCategory === 'standard' ? `${rate}%` : '0%'}</span>
                    <strong className="inv-total">{sar(p.total)}</strong>
                    <button type="button" className="inv-remove" aria-label={`Remove line ${index + 1}`} disabled={lines.length === 1} onClick={() => { setLines((prev) => prev.filter((x) => x.key !== l.key)); setErrors({}); }}>
                      <IconTrash />
                    </button>
                  </div>

                  <div className="inv-line-extra">
                    {l.custom && (
                      <>
                        <label className="inv-field">
                          <span><Bi en="Item name (English)" ar="اسم الصنف (بالإنجليزية)" /></span>
                          <input type="text" maxLength={200} value={l.nameEn} onChange={(ev) => update(l.key, { nameEn: ev.target.value })} />
                          <FieldError text={e('nameEn')} />
                        </label>
                        <label className="inv-field">
                          <span><Bi en="Item name (Arabic)" ar="اسم الصنف (بالعربية)" /></span>
                          <input type="text" dir="rtl" maxLength={200} value={l.nameAr} onChange={(ev) => update(l.key, { nameAr: ev.target.value })} />
                        </label>
                      </>
                    )}
                    <div className="inv-field">
                      <span><Bi en="VAT category" ar="فئة الضريبة" /></span>
                      <Dropdown
                        label={`VAT category, line ${index + 1}`}
                        value={l.vatCategory}
                        onChange={(v) => update(l.key, { vatCategory: v, exemptionReasonCode: '' })}
                        options={CATEGORIES.map((c) => ({ value: c, label: <Bi {...vatLabel(c, rate)} /> }))}
                      />
                      <FieldError text={e('vatCategory')} />
                    </div>
                    {l.vatCategory !== 'standard' && (
                      <div className="inv-field inv-reason">
                        <span><Bi en="Reason (ZATCA)" ar="السبب (هيئة الزكاة)" /> <b className="required">*</b></span>
                        <Dropdown
                          label={`Exemption reason, line ${index + 1}`}
                          placeholder={<Bi en="Choose a reason" ar="اختر السبب" />}
                          value={l.exemptionReasonCode}
                          onChange={(v) => update(l.key, { exemptionReasonCode: v })}
                          options={reasonChoices.map((r) => ({ value: r.code, label: <BiLines en={r.en} ar={r.ar} />, short: r.code }))}
                        />
                        <FieldError text={e('exemptionReasonCode')} />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            <button type="button" className="inv-add" onClick={() => setLines((prev) => [...prev, newLine()])}>
              <IconPlus /> <Bi en="Add line" ar="إضافة سطر" />
            </button>
          </section>

          <section className="card inv-card">
            <h2><En>Notes</En><Ar>الملاحظات</Ar></h2>
            <label className="inv-field">
              <Bi en="Notes (printed on the invoice)" ar="ملاحظات (تُطبع على الفاتورة)" />
              <textarea rows={3} dir="auto" maxLength={1000} value={notes} onChange={(e) => { setNotes(e.target.value); clear('notes'); }} />
              <FieldError text={fieldError('notes')} />
            </label>
          </section>

          {failure && (
            <div className="error" role="alert">
              <Message text={failure.message} />
              {failure.code === 'PROFILE_INCOMPLETE' && user.role === 'owner' && <> <Link to="/company-setup"><Bi en="Complete the company profile" ar="أكمل ملف الشركة" /></Link></>}
              {failure.code === 'CERTIFICATE_EXPIRED' && (user.role === 'owner'
                ? <> <Link to="/zatca-settings?renew=1" className="button-link"><Bi en="Renew now" ar="جدّد الآن" /></Link></>
                : <div className="muted"><Bi en="Ask your workspace owner to renew the certificate." ar="اطلب من مالك مساحة العمل تجديد الشهادة." /></div>)}
            </div>
          )}
          <div className="inv-actions">
            <button type="button" className="plain" disabled={busy} onClick={() => navigate(existing ? `/invoices/${existing.id}` : '/invoices')}>
              <Bi en="Cancel" ar="إلغاء" />
            </button>
            <button type="button" className="plain" disabled={busy} onClick={() => save(false)}>
              <Bi en="Save draft" ar="حفظ كمسودة" />
            </button>
            <button type="button" disabled={busy} onClick={() => save(true)}>
              {busy ? <Bi en="Saving…" ar="جارٍ الحفظ…" /> : <Bi en="Issue invoice" ar="إصدار الفاتورة" />}
            </button>
          </div>
        </div>

        <aside className="card inv-card inv-totals">
          <h2><Bi en="Totals" ar="الإجماليات" /></h2>
          <dl>
            {totals.discount > 0 && <div><dt><Bi en="Discount" ar="الخصم" /></dt><dd>{sar(totals.discount)}</dd></div>}
            <div><dt><Bi en="Total excl. VAT" ar="الإجمالي غير شامل الضريبة" /></dt><dd>{sar(totals.net)}</dd></div>
            <div><dt><Bi en="VAT" ar="الضريبة" /></dt><dd>{sar(totals.vat)}</dd></div>
            <div className="grand"><dt><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></dt><dd>{sar(totals.total)}</dd></div>
          </dl>
          <p>
            <En>{lines.length} {lines.length === 1 ? 'line' : 'lines'} · the final figures are calculated when you save</En>
            <Ar>عدد الأسطر: {lines.length} · تُحسب الأرقام النهائية عند الحفظ</Ar>
          </p>
        </aside>
      </form>
    </div>
  );
}
