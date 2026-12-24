import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import CustomerModal from '../components/CustomerModal.jsx';
import InfoList, { customerRows } from '../components/InfoList.jsx';
import Modal from '../components/Modal.jsx';
import { Ar, Bi, BiLines, CUSTOMER_TYPES, PageTitle, Name } from '../components/Bilingual.jsx';
import { IconPlus, IconSearch, IconEye, IconPencil, IconTrash, IconRestore, IconInvoices } from '../components/icons.jsx';

const TYPE_FILTERS = [['', { en: 'All', ar: 'الكل' }], ...Object.entries(CUSTOMER_TYPES)];

// spaces are ignored, so a phone number is found however it is typed
const squash = (text) => text.toLowerCase().replace(/\s/g, '');

export default function Customers() {
  const t = useText();
  const { user } = useAuth();
  const { customers, addCustomer, updateCustomer } = useDemoData();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(null); // 'new' or the customer being edited
  const [viewing, setViewing] = useState(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const readOnly = isViewer(user.role);
  // a phone has no room for the long one
  const searchHint = window.innerWidth > 560 ? t('Search name, VAT number, phone, city', 'بحث') : t('Name or phone', 'الاسم أو الهاتف');

  const active = customers.filter((c) => !c.deleted);
  const shown = (showDeleted ? customers : active).filter(
    (c) =>
      (!type || c.type === type) &&
      squash([c.name, c.nameAr, c.vatNumber, c.phone, c.city].join(' ')).includes(squash(search))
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
        <div className="dash-actions">
          <button type="button" className="new-invoice" disabled={readOnly} onClick={() => setEditing('new')}>
            <IconPlus /> <Bi en="Add customer" ar="إضافة عميل" />
          </button>
        </div>
      </div>

      {readOnly && (
        <div className="readonly-banner">
          <BiLines en="You have read-only access to customers." ar="لديك صلاحية الاطلاع فقط على العملاء." />
        </div>
      )}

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
            <button type="button" role="switch" aria-checked={showDeleted} className="switch" onClick={() => setShowDeleted((v) => !v)}>
              <span className="switch-track" aria-hidden="true"><span /></span>
              <Bi en="Show deleted" ar="عرض المحذوفات" />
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
              {shown.map((c) => (
                <tr key={c.id} className={c.deleted ? 'deleted' : ''}>
                  <td>
                    <Name className="item-name" en={c.name} ar={c.nameAr} />
                  </td>
                  <td>
                    <span className={`vat-pill ${c.type.toLowerCase()}`}><Bi {...CUSTOMER_TYPES[c.type]} /></span>
                  </td>
                  <td className="mono">{c.vatNumber || '—'}</td>
                  <td>
                    {c.phone ? <bdi dir="ltr">{c.phone}</bdi> : c.email || '—'}
                    {c.phone && c.email && <span className="sub">{c.email}</span>}
                  </td>
                  <td>{c.city || '—'}</td>
                  <td>
                    <div className="item-actions">
                      <button type="button" title={t('View customer', 'عرض العميل')} aria-label={`View ${c.name}`} onClick={() => setViewing(c)}>
                        <IconEye />
                      </button>
                      {!readOnly &&
                        (c.deleted ? (
                          <button type="button" title={t('Restore customer', 'استعادة العميل')} aria-label={`Restore ${c.name}`} onClick={() => updateCustomer(c.id, { deleted: false })}>
                            <IconRestore />
                          </button>
                        ) : (
                          <>
                            <button type="button" title={t('Edit customer', 'تعديل العميل')} aria-label={`Edit ${c.name}`} onClick={() => setEditing(c)}>
                              <IconPencil />
                            </button>
                            <button type="button" className="danger" title={t('Delete customer', 'حذف العميل')} aria-label={`Delete ${c.name}`} onClick={() => updateCustomer(c.id, { deleted: true })}>
                              <IconTrash />
                            </button>
                          </>
                        ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && (
          <div className="empty-state"><Bi en="No customers match your search." ar="لا يوجد عملاء مطابقون." /></div>
        )}
      </section>
      <p className="prototype-note">
        <BiLines en="Sample data and changes are only kept for this session." ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة." />
      </p>

      {viewing && (
        <Modal title={viewing.name} titleAr={viewing.nameAr} onClose={() => setViewing(null)}>
          <InfoList
            rows={[
              ['Type', 'النوع', <Bi {...CUSTOMER_TYPES[viewing.type]} />],
              ...customerRows(viewing).slice(1), // the name is already the title
              ['Phone', 'الهاتف', viewing.phone && <bdi dir="ltr">{viewing.phone}</bdi>],
              ['Email', 'البريد الإلكتروني', viewing.email],
            ]}
          />
          <div className="modal-actions">
            <button type="button" onClick={() => navigate(`/invoices?q=${encodeURIComponent(viewing.name)}`)}>
              <IconInvoices /> <Bi en="Invoice history" ar="سجل الفواتير" />
            </button>
          </div>
        </Modal>
      )}
      {editing && (
        <CustomerModal
          customer={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(values) => (editing === 'new' ? addCustomer(values) : updateCustomer(editing.id, values))}
        />
      )}
    </div>
  );
}
