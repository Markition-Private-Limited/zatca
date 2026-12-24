import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import ItemModal from '../components/ItemModal.jsx';
import { Ar, Bi, BiLines, PageTitle, VAT_AR, CATEGORY_AR, En, Name } from '../components/Bilingual.jsx';
import { IconPlus, IconSearch, IconPencil, IconTrash, IconRestore } from '../components/icons.jsx';

const money = (n) => `SAR ${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const Th = ({ en, ar, className }) => (
  <th className={className}>
    <En><span>{en}</span></En>
    <Ar>{ar}</Ar>
  </th>
);

export default function Items() {
  const t = useText();
  const { user } = useAuth();
  const { items, addItem, updateItem, vatRate } = useDemoData();
  const [editing, setEditing] = useState(null); // 'new' or the item being edited
  const [search, setSearch] = useState('');
  const [showDeleted, setShowDeleted] = useState(false);
  const readOnly = isViewer(user.role);
  // a phone has no room for the long one
  const searchHint = window.innerWidth > 560 ? t('Search name, code or category', 'الاسم أو الرمز أو الفئة') : t('Name or code', 'الاسم أو الرمز');

  const active = items.filter((i) => !i.deleted);
  const query = search.trim().toLowerCase();
  const shown = (showDeleted ? items : active).filter((i) =>
    [i.name, i.nameAr, i.code, i.category, CATEGORY_AR[i.category]].join(' ').toLowerCase().includes(query)
  );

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
          <button type="button" className="new-invoice" disabled={readOnly} onClick={() => setEditing('new')}>
            <IconPlus /> <Bi en="Add item" ar="إضافة صنف" />
          </button>
        </div>
      </div>

      {readOnly && (
        <div className="readonly-banner">
          <BiLines en="You have read-only access to items &amp; services." ar="لديك صلاحية الاطلاع فقط على الأصناف والخدمات." />
        </div>
      )}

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
          <button type="button" role="switch" aria-checked={showDeleted} className="switch" onClick={() => setShowDeleted((v) => !v)}>
            <span className="switch-track" aria-hidden="true"><span /></span>
            <Bi en="Show deleted" ar="عرض المحذوفات" />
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
              {shown.map((i) => (
                <tr key={i.id} className={i.deleted ? 'deleted' : ''}>
                  <td>
                    <Name className="item-name" en={i.name} ar={i.nameAr} />
                    {i.description && <span className="sub" dir="auto">{i.description}</span>}
                  </td>
                  <td className="muted">{i.code}</td>
                  <td className="muted">
                    <Name en={i.category} ar={CATEGORY_AR[i.category]} />
                  </td>
                  <td className="num">{money(i.price)}</td>
                  <td>
                    <span className="vat-pill"><Bi en={i.vatCategory} ar={VAT_AR[i.vatCategory]} /></span>
                  </td>
                  <td className="num strong">{money(i.price * (1 + vatRate(i.vatCategory)))}</td>
                  <td>
                    {!readOnly && (
                      <div className="item-actions">
                        {i.deleted ? (
                          <button type="button" title={t('Restore item', 'استعادة الصنف')} aria-label={`Restore ${i.name}`} onClick={() => updateItem(i.id, { deleted: false })}>
                            <IconRestore />
                          </button>
                        ) : (
                          <>
                            <button type="button" title={t('Edit item', 'تعديل الصنف')} aria-label={`Edit ${i.name}`} onClick={() => setEditing(i)}>
                              <IconPencil />
                            </button>
                            <button type="button" className="danger" title={t('Delete item', 'حذف الصنف')} aria-label={`Delete ${i.name}`} onClick={() => updateItem(i.id, { deleted: true })}>
                              <IconTrash />
                            </button>
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {shown.length === 0 && (
          <div className="empty-state"><Bi en="No items match your search." ar="لا توجد أصناف مطابقة." /></div>
        )}
      </section>
      <p className="prototype-note">
        <BiLines en="Sample data and changes are only kept for this session." ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة." />
      </p>

      {editing && (
        <ItemModal
          item={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSave={(values) => (editing === 'new' ? addItem(values) : updateItem(editing.id, values))}
        />
      )}
    </div>
  );
}
