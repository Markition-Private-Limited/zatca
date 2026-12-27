import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { DEMO } from '../demo.js';
import { useCustomers } from '../data/records.js';
import { isViewer } from '../access.js';
import CustomerModal from '../components/CustomerModal.jsx';
import InfoList, { customerRows } from '../components/InfoList.jsx';
import CustomerHistory from '../components/CustomerHistory.jsx';
import Modal from '../components/Modal.jsx';
import { ConfirmDelete, EmptyState, ErrorState, LoadingState } from '../components/RecordStates.jsx';
import { useToast } from '../components/Toast.jsx';
import { Bi, BiLines, CUSTOMER_KINDS, Message, PageTitle, Name } from '../components/Bilingual.jsx';
import { IconPlus, IconSearch, IconEye, IconPencil, IconTrash, IconRestore, IconBan, IconInvoices } from '../components/icons.jsx';

const TYPE_FILTERS = [['', { en: 'All', ar: 'الكل' }], ...Object.entries(CUSTOMER_KINDS)];
const NOUN = { en: 'customers', ar: 'العملاء' };

// spaces are ignored, so a phone number is found however it is typed
const squash = (text) => text.toLowerCase().replace(/\s/g, '');

// a customer known only by an Arabic name shows it once
const namesOf = (c) => (c.nameEn ? { en: c.nameEn, ar: c.nameAr } : { en: c.nameAr, ar: '' });

export default function Customers() {
  const t = useText();
  const { user } = useAuth();
  const store = useCustomers();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null); // 'new' or the customer being edited
  const [viewing, setViewing] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(null); // the customer an action is running for
  const [failure, setFailure] = useState(''); // why the last deactivate/reactivate was refused
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [hideInactive, setHideInactive] = useState(false);
  const readOnly = isViewer(user.role);
  // a phone has no room for the long one
  const searchHint = window.innerWidth > 560 ? t('Search name, VAT number, phone, city', 'بحث') : t('Name or phone', 'الاسم أو الهاتف');

  const { records, status } = store;
  const active = records.filter((c) => c.isActive);
  const shown = records.filter(
    (c) =>
      (!hideInactive || c.isActive) &&
      (!type || c.type === type) &&
      squash([c.nameEn, c.nameAr, c.vatNumber, c.idNumber, c.phone, c.email, c.city].join(' ')).includes(squash(search))
  );

  const changeStatus = async (c, makeActive) => {
    setBusy(c.id);
    setFailure('');
    try {
      await store.setActive(c.id, makeActive);
      toast(makeActive ? { en: 'Customer reactivated', ar: 'تمت إعادة تفعيل العميل' } : { en: 'Customer deactivated', ar: 'تم إيقاف العميل' });
    } catch (err) {
      setFailure(err.message);
    } finally {
      setBusy(null);
    }
  };

  const save = async (values) => {
    if (editing === 'new') {
      await store.create(values);
      toast({ en: 'Customer added', ar: 'تمت إضافة العميل' });
    } else {
      await store.update(editing.id, values);
      toast({ en: 'Changes saved', ar: 'تم حفظ التغييرات' });
    }
  };

  const addButton = (
    <button type="button" className="new-invoice" disabled={readOnly} onClick={() => setEditing('new')}>
      <IconPlus /> <Bi en="Add customer" ar="إضافة عميل" />
    </button>
  );

  return (
    <div className="content wide-content">
      <div className="dash-header items-header">
        <PageTitle
          en="Customers"
          ar="العملاء"
          sub={`${active.length} ${active.length === 1 ? 'customer' : 'customers'}`}
          subAr={`عدد العملاء: ${active.length}`}
        />
        <div className="dash-actions">{addButton}</div>
      </div>

      {readOnly && (
        <div className="readonly-banner">
          <BiLines en="You have read-only access to customers." ar="لديك صلاحية الاطلاع فقط على العملاء." />
        </div>
      )}
      {failure && <div className="error" role="alert"><Message text={failure} /></div>}

      {status === 'loading' && <section className="card items-card"><LoadingState noun={NOUN} /></section>}
      {status === 'error' && <section className="card items-card"><ErrorState noun={NOUN} error={store.error} onRetry={store.reload} /></section>}
      {status === 'ready' && records.length === 0 && (
        <section className="card items-card">
          <EmptyState
            title={{ en: 'No customers yet', ar: 'لا يوجد عملاء بعد' }}
            hint={
              readOnly
                ? { en: 'Customers your team adds will appear here.', ar: 'سيظهر هنا العملاء الذين يضيفهم فريقك.' }
                : { en: 'Add your first customer to start invoicing.', ar: 'أضف أول عميل لتبدأ في إصدار الفواتير.' }
            }
            action={!readOnly && (
              <button type="button" className="new-invoice" onClick={() => setEditing('new')}>
                <IconPlus /> <Bi en="Add your first customer" ar="أضف أول عميل" />
              </button>
            )}
          />
        </section>
      )}

      {status === 'ready' && records.length > 0 && (
        <section className="card items-card customers" aria-label="Customer list">
          <div className="items-toolbar">
            <span className="items-search">
              <IconSearch />
              <input
                type="search"
                aria-label="Search name, VAT number, phone, city"
                placeholder={searchHint}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
            <div className="customer-filters">
              <div className="segmented" role="group" aria-label="Customer type">
                {TYPE_FILTERS.map(([value, label]) => (
                  <button key={value} type="button" aria-pressed={type === value} onClick={() => setType(value)}>
                    <Bi {...label} />
                  </button>
                ))}
              </div>
              <button type="button" role="switch" aria-checked={hideInactive} className="switch" onClick={() => setHideInactive((v) => !v)}>
                <span className="switch-track" aria-hidden="true"><span /></span>
                <Bi en="Hide deactivated" ar="إخفاء غير النشطين" />
              </button>
            </div>
          </div>

          <div className="items-scroll">
            <table>
              <thead>
                <tr>
                  <th><Bi en="Customer" ar="العميل" /></th>
                  <th><Bi en="Type" ar="النوع" /></th>
                  <th><Bi en="VAT number" ar="الرقم الضريبي" /></th>
                  <th><Bi en="Contact" ar="التواصل" /></th>
                  <th><Bi en="City" ar="المدينة" /></th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => {
                  const names = namesOf(c);
                  return (
                    <tr key={c.id} className={c.isActive ? '' : 'inactive'}>
                      <td>
                        <Name className="item-name" {...names} />
                        {!c.isActive && <span className="inactive-pill"><Bi en="Deactivated" ar="غير نشط" /></span>}
                      </td>
                      <td>
                        <span className={`vat-pill ${c.type === 'business' ? 'b2b' : 'b2c'}`}><Bi {...CUSTOMER_KINDS[c.type]} /></span>
                      </td>
                      <td className="mono">{c.vatNumber || '—'}</td>
                      <td>
                        {c.phone ? <bdi dir="ltr">{c.phone}</bdi> : c.email || '—'}
                        {c.phone && c.email && <span className="sub">{c.email}</span>}
                      </td>
                      <td>{c.city || '—'}</td>
                      <td>
                        <div className="item-actions">
                          <button type="button" title={t('View customer', 'عرض العميل')} aria-label={`View ${names.en}`} onClick={() => setViewing(c)}>
                            <IconEye />
                          </button>
                          {!readOnly && (
                            <>
                              <button type="button" title={t('Edit customer', 'تعديل العميل')} aria-label={`Edit ${names.en}`} disabled={busy === c.id} onClick={() => setEditing(c)}>
                                <IconPencil />
                              </button>
                              {c.isActive ? (
                                <button type="button" title={t('Deactivate customer', 'إيقاف العميل')} aria-label={`Deactivate ${names.en}`} disabled={busy === c.id} onClick={() => changeStatus(c, false)}>
                                  <IconBan />
                                </button>
                              ) : (
                                <button type="button" title={t('Reactivate customer', 'إعادة تفعيل العميل')} aria-label={`Reactivate ${names.en}`} disabled={busy === c.id} onClick={() => changeStatus(c, true)}>
                                  <IconRestore />
                                </button>
                              )}
                              <button
                                type="button"
                                className="danger"
                                title={c.inUse ? t('Used on an invoice, so it can only be deactivated', 'مستخدم في فاتورة، لذلك يمكن إيقافه فقط') : t('Delete customer', 'حذف العميل')}
                                aria-label={`Delete ${names.en}`}
                                disabled={c.inUse || busy === c.id}
                                onClick={() => setDeleting(c)}
                              >
                                <IconTrash />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && (
            <div className="empty-state"><Bi en="No customers match your search." ar="لا يوجد عملاء مطابقون." /></div>
          )}
        </section>
      )}
      {DEMO && (
        <p className="prototype-note">
          <BiLines en="Sample data and changes are only kept for this session." ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة." />
        </p>
      )}

      {viewing && (
        <Modal title={namesOf(viewing).en} titleAr={namesOf(viewing).ar || namesOf(viewing).en} onClose={() => setViewing(null)}>
          <InfoList
            rows={[
              ['Type', 'النوع', <Bi {...CUSTOMER_KINDS[viewing.type]} />],
              ['Status', 'الحالة', viewing.isActive ? <Bi en="Active" ar="نشط" /> : <Bi en="Deactivated" ar="غير نشط" />],
              ...customerRows(viewing).slice(1), // the name is already the title
              ['Phone', 'الهاتف', viewing.phone && <bdi dir="ltr">{viewing.phone}</bdi>],
              ['Email', 'البريد الإلكتروني', viewing.email],
            ]}
          />
          {DEMO ? (
            <div className="modal-actions">
              <button type="button" onClick={() => navigate(`/invoices?q=${encodeURIComponent(namesOf(viewing).en)}`)}>
                <IconInvoices /> <Bi en="Invoice history" ar="سجل الفواتير" />
              </button>
            </div>
          ) : (
            <CustomerHistory customerId={viewing.id} />
          )}
        </Modal>
      )}
      {editing && (
        <CustomerModal customer={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSave={save} />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete customer"
          titleAr="حذف العميل"
          name={namesOf(deleting).en}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await store.remove(deleting.id);
            toast({ en: 'Customer deleted', ar: 'تم حذف العميل' });
          }}
        />
      )}
    </div>
  );
}
