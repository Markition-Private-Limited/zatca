import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { DEMO } from '../demo.js';
import { useItems } from '../data/records.js';
import { useVat } from '../context/VatContext.jsx';
import { isViewer } from '../access.js';
import ItemModal from '../components/ItemModal.jsx';
import { ConfirmDelete, EmptyState, ErrorState, LoadingState } from '../components/RecordStates.jsx';
import { useToast } from '../components/Toast.jsx';
import { Ar, Bi, BiLines, Message, PageTitle, CATEGORY_AR, En, Name, vatLabel } from '../components/Bilingual.jsx';
import { IconPlus, IconSearch, IconPencil, IconTrash, IconRestore, IconBan } from '../components/icons.jsx';

const NOUN = { en: 'items', ar: 'الأصناف' };
const money = (n) => `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Th = ({ en, ar, className }) => (
  <th className={className}>
    <En><span>{en}</span></En>
    <Ar>{ar}</Ar>
  </th>
);

// an item known only by an Arabic name shows it once
const namesOf = (i) => (i.nameEn ? { en: i.nameEn, ar: i.nameAr } : { en: i.nameAr, ar: '' });

export default function Items() {
  const t = useText();
  const { user } = useAuth();
  const store = useItems();
  const vatInfo = useVat();
  const toast = useToast();
  const [editing, setEditing] = useState(null); // 'new' or the item being edited
  const [deleting, setDeleting] = useState(null);
  const [busy, setBusy] = useState(null);
  const [failure, setFailure] = useState('');
  const [search, setSearch] = useState('');
  const [hideInactive, setHideInactive] = useState(false);
  const readOnly = isViewer(user.role);
  // a phone has no room for the long one
  const searchHint = window.innerWidth > 560 ? t('Search name, code or category', 'الاسم أو الرمز أو الفئة') : t('Name or code', 'الاسم أو الرمز');

  // the page is ready when the items and the VAT information (the rate and the reasons) have both arrived
  const status = store.status !== 'ready' ? store.status : vatInfo.status;
  const vat = vatInfo.vat;
  const { records } = store;
  const active = records.filter((i) => i.isActive);
  const query = search.trim().toLowerCase();
  const shown = records.filter(
    (i) =>
      (!hideInactive || i.isActive) &&
      [i.nameEn, i.nameAr, i.code, i.category, CATEGORY_AR[i.category], i.description].join(' ').toLowerCase().includes(query)
  );
  // the rate comes from the platform setting, never from the item
  const rateOf = (i) => (i.vatCategory === 'standard' ? vat.standardRate : 0);

  const retry = () => {
    store.reload();
    vatInfo.reload();
  };

  const changeStatus = async (i, makeActive) => {
    setBusy(i.id);
    setFailure('');
    try {
      await store.setActive(i.id, makeActive);
      toast(makeActive ? { en: 'Item reactivated', ar: 'تمت إعادة تفعيل الصنف' } : { en: 'Item deactivated', ar: 'تم إيقاف الصنف' });
    } catch (err) {
      setFailure(err.message);
    } finally {
      setBusy(null);
    }
  };

  const save = async (values) => {
    if (editing === 'new') {
      await store.create(values);
      toast({ en: 'Item added', ar: 'تمت إضافة الصنف' });
    } else {
      await store.update(editing.id, values);
      toast({ en: 'Changes saved', ar: 'تم حفظ التغييرات' });
    }
  };

  return (
    <div className="content wide-content">
      <div className="dash-header items-header">
        <PageTitle
          en="Items &amp; services"
          ar="الأصناف والخدمات"
          sub={`${active.length} ${active.length === 1 ? 'item' : 'items'}`}
          subAr={`عدد الأصناف: ${active.length}`}
        />
        <div className="dash-actions">
          <button type="button" className="new-invoice" disabled={readOnly || status !== 'ready'} onClick={() => setEditing('new')}>
            <IconPlus /> <Bi en="Add item" ar="إضافة صنف" />
          </button>
        </div>
      </div>

      {readOnly && (
        <div className="readonly-banner">
          <BiLines en="You have read-only access to items &amp; services." ar="لديك صلاحية الاطلاع فقط على الأصناف والخدمات." />
        </div>
      )}
      {failure && <div className="error" role="alert"><Message text={failure} /></div>}

      {status === 'loading' && <section className="card items-card"><LoadingState noun={NOUN} /></section>}
      {status === 'error' && <section className="card items-card"><ErrorState noun={NOUN} error={store.error || vatInfo.error} onRetry={retry} /></section>}
      {status === 'ready' && records.length === 0 && (
        <section className="card items-card">
          <EmptyState
            title={{ en: 'No items yet', ar: 'لا توجد أصناف بعد' }}
            hint={
              readOnly
                ? { en: 'Items your team adds will appear here.', ar: 'ستظهر هنا الأصناف التي يضيفها فريقك.' }
                : { en: 'Add your first item or service to start invoicing.', ar: 'أضف أول صنف أو خدمة لتبدأ في إصدار الفواتير.' }
            }
            action={!readOnly && (
              <button type="button" className="new-invoice" onClick={() => setEditing('new')}>
                <IconPlus /> <Bi en="Add your first item" ar="أضف أول صنف" />
              </button>
            )}
          />
        </section>
      )}

      {status === 'ready' && records.length > 0 && (
        <section className="card items-card catalog" aria-label="Item catalog">
          <div className="items-toolbar">
            <span className="items-search">
              <IconSearch />
              <input
                type="search"
                aria-label="Search name, code or category"
                placeholder={searchHint}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
            <button type="button" role="switch" aria-checked={hideInactive} className="switch" onClick={() => setHideInactive((v) => !v)}>
              <span className="switch-track" aria-hidden="true"><span /></span>
              <Bi en="Hide deactivated" ar="إخفاء غير النشطين" />
            </button>
          </div>

          <div className="items-scroll">
            <table>
              <thead>
                <tr>
                  <Th en="Item" ar="الصنف" />
                  <Th en="Code" ar="الرمز" />
                  <Th en="Category" ar="الفئة" />
                  <Th en="Price (excl. VAT)" ar="السعر غير شامل الضريبة" className="num" />
                  <Th en="VAT" ar="الضريبة" />
                  <Th en="Price with VAT" ar="السعر شامل الضريبة" className="num" />
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {shown.map((i) => {
                  const names = namesOf(i);
                  const reason = i.exemptionReasonCode && vat.exemptionReasons.find((r) => r.code === i.exemptionReasonCode);
                  return (
                    <tr key={i.id} className={i.isActive ? '' : 'inactive'}>
                      <td>
                        <Name className="item-name" {...names} />
                        {!i.isActive && <span className="inactive-pill"><Bi en="Deactivated" ar="غير نشط" /></span>}
                        {i.description && <span className="sub" dir="auto">{i.description}</span>}
                      </td>
                      <td className="muted">{i.code}</td>
                      <td className="muted">
                        <Name en={i.category} ar={CATEGORY_AR[i.category]} />
                      </td>
                      <td className="num">{money(i.unitPrice)}</td>
                      <td>
                        <span className="vat-pill"><Bi {...vatLabel(i.vatCategory, vat.standardRate)} /></span>
                        {reason && <span className="sub" title={reason.en}><bdi dir="ltr">{reason.code}</bdi></span>}
                      </td>
                      <td className="num strong">{money(Math.round(i.unitPrice * (100 + rateOf(i))) / 100)}</td>
                      <td>
                        {!readOnly && (
                          <div className="item-actions">
                            <button type="button" title={t('Edit item', 'تعديل الصنف')} aria-label={`Edit ${names.en}`} disabled={busy === i.id} onClick={() => setEditing(i)}>
                              <IconPencil />
                            </button>
                            {i.isActive ? (
                              <button type="button" title={t('Deactivate item', 'إيقاف الصنف')} aria-label={`Deactivate ${names.en}`} disabled={busy === i.id} onClick={() => changeStatus(i, false)}>
                                <IconBan />
                              </button>
                            ) : (
                              <button type="button" title={t('Reactivate item', 'إعادة تفعيل الصنف')} aria-label={`Reactivate ${names.en}`} disabled={busy === i.id} onClick={() => changeStatus(i, true)}>
                                <IconRestore />
                              </button>
                            )}
                            <button
                              type="button"
                              className="danger"
                              title={i.inUse ? t('Used on an invoice, so it can only be deactivated', 'مستخدم في فاتورة، لذلك يمكن إيقافه فقط') : t('Delete item', 'حذف الصنف')}
                              aria-label={`Delete ${names.en}`}
                              disabled={i.inUse || busy === i.id}
                              onClick={() => setDeleting(i)}
                            >
                              <IconTrash />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {shown.length === 0 && (
            <div className="empty-state"><Bi en="No items match your search." ar="لا توجد أصناف مطابقة." /></div>
          )}
        </section>
      )}
      {DEMO && (
        <p className="prototype-note">
          <BiLines en="Sample data and changes are only kept for this session." ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة." />
        </p>
      )}

      {editing && vat && (
        <ItemModal item={editing === 'new' ? null : editing} vat={vat} onClose={() => setEditing(null)} onSave={save} />
      )}
      {deleting && (
        <ConfirmDelete
          title="Delete item"
          titleAr="حذف الصنف"
          name={namesOf(deleting).en}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await store.remove(deleting.id);
            toast({ en: 'Item deleted', ar: 'تم حذف الصنف' });
          }}
        />
      )}
    </div>
  );
}
