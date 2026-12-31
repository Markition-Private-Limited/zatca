// The invoice list for signed-in companies: the company's real documents, found on the server.
import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useText } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api, files } from '../api/client.js';
import { useLoad, useDebounced } from '../data/useLoad.js';
import { riyadhDate, sar, shownStatus, typeLabel } from '../data/invoiceFormat.js';
import { isViewer } from '../access.js';
import Dropdown from '../components/Dropdown.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/RecordStates.jsx';
import { Ar, Bi, BiLines, En, Name, PageTitle } from '../components/Bilingual.jsx';
import { IconCalendar, IconDocument, IconDownload, IconEye, IconPlus, IconReceipt, IconSearch } from '../components/icons.jsx';

const pick = (all, list) => [{ value: '', label: <Bi {...all} /> }, ...list.map(([value, en, ar]) => ({ value, label: <Bi en={en} ar={ar} /> }))];
const STATUS_CHOICES = pick({ en: 'All statuses', ar: 'جميع الحالات' }, [['draft', 'Draft', 'مسودة'], ['issued', 'Issued', 'صادرة'], ['pending', 'Pending', 'قيد الانتظار'], ['cleared', 'Cleared', 'تم التصريح'], ['reported', 'Reported', 'تم الإبلاغ'], ['rejected', 'Rejected', 'مرفوضة']]);
const TYPE_CHOICES = pick({ en: 'All types', ar: 'جميع الأنواع' }, [['standard', 'Standard (B2B)', 'قياسية (B2B)'], ['simplified', 'Simplified (B2C)', 'مبسطة (B2C)']]);
const DOC_CHOICES = pick({ en: 'All documents', ar: 'كل المستندات' }, [['invoice', 'Invoices', 'الفواتير'], ['credit_note', 'Credit notes', 'الإشعارات الدائنة'], ['debit_note', 'Debit notes', 'الإشعارات المدينة']]);

const EMPTY = { q: '', docType: '', type: '', status: '', from: '', to: '', minAmount: '', maxAmount: '' };
const PAGE = 25;

const MonthCard = ({ en, ar, icon, hint, children }) => (
  <section className="card month-card">
    <div>
      <h2><En>{en}</En><Ar>{ar}</Ar></h2>
      <p className="month-value">{children}</p>
      {hint && <p className="month-hint">{hint}</p>}
    </div>
    <span className="month-icon">{icon}</span>
  </section>
);

export default function Invoices() {
  const t = useText();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState({ ...EMPTY, q: params.get('q') || '', status: ['draft', 'issued', 'pending', 'cleared', 'reported', 'rejected'].includes(params.get('status')) ? params.get('status') : '' });
  const [page, setPage] = useState(1);
  const q = useDebounced(filters.q, 300);
  const minAmount = useDebounced(filters.minAmount, 400);
  const maxAmount = useDebounced(filters.maxAmount, 400);

  const set = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };

  const cashier = user.role === 'cashier';
  const readOnly = isViewer(user.role);
  const trialEnded = user.company.isTrialActive === false;
  const canCreate = !readOnly && user.company.isProfileComplete && !trialEnded;
  const canExport = !cashier; // the server refuses it for a cashier too

  const query = { ...filters, q, minAmount, maxAmount };
  const list = useLoad(() => api.listInvoices({ ...query, page, limit: PAGE }), [JSON.stringify(query), page]);
  const month = useLoad(() => api.dashboard(), []);

  const data = list.data;
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE)) : 1;
  const filtered = Object.values(filters).some(Boolean);

  return (
    <div className="content wide-content">
      <div className="dash-header items-header">
        <PageTitle
          en="Invoices"
          ar="الفواتير"
          sub={cashier ? 'Invoices you created' : 'Invoices, credit notes and debit notes'}
          subAr={cashier ? 'الفواتير التي أنشأتها' : 'الفواتير والإشعارات الدائنة والمدينة'}
        />
        <div className="dash-actions">
          <button
            type="button"
            className="new-invoice"
            disabled={!canCreate}
            title={
              !user.company.isProfileComplete
                ? t('Complete your company profile before creating invoices.', 'أكمل ملف الشركة قبل إنشاء الفواتير')
                : trialEnded
                  ? t('Your trial has ended.', 'انتهت الفترة التجريبية')
                  : ''
            }
            onClick={() => navigate('/invoices/new')}
          >
            <IconPlus /> <Bi en="New invoice" ar="فاتورة جديدة" />
          </button>
        </div>
      </div>

      {!user.company.isProfileComplete && (
        <div className="error" style={{ margin: '0 0 16px' }}>
          <BiLines
            en={<>Your company profile is incomplete, so invoices cannot be created yet. {user.role === 'owner' && <Link to="/company-setup">Complete it</Link>}</>}
            ar={<>ملف الشركة غير مكتمل، ولا يمكن إنشاء الفواتير بعد. {user.role === 'owner' && <Link to="/company-setup">أكمله</Link>}</>}
          />
        </div>
      )}
      {trialEnded && (
        <div className="error" style={{ margin: '0 0 16px' }}>
          <BiLines
            en="Your trial has ended. You can still view and download your invoices, but you can't issue new ones."
            ar="انتهت الفترة التجريبية. لا يزال بإمكانك عرض فواتيرك وتنزيلها، لكن لا يمكنك إصدار فواتير جديدة."
          />
        </div>
      )}
      {readOnly && (
        <div className="readonly-banner" style={{ margin: '0 0 16px' }}>
          <BiLines en="You have read-only access to invoices." ar="لديك صلاحية الاطلاع فقط على الفواتير." />
        </div>
      )}

      {month.status === 'ready' && (
        <div className="month-cards">
          <MonthCard
            en="Sales this month"
            ar="مبيعات هذا الشهر"
            icon={<IconReceipt />}
            hint={<Bi en="Including VAT, after credit notes" ar="شاملة الضريبة، بعد خصم الإشعارات الدائنة" />}
          >
            {sar(month.data.current.sales)}
          </MonthCard>
          <MonthCard en="VAT this month" ar="ضريبة هذا الشهر" icon={<IconDocument />}>
            {sar(month.data.current.vat)}
          </MonthCard>
          <MonthCard en="Invoices this month" ar="فواتير هذا الشهر" icon={<IconCalendar />} hint={<Bi en="Issued, not counting notes" ar="الصادرة، دون الإشعارات" />}>
            {month.data.current.invoices}
          </MonthCard>
        </div>
      )}

      <section className="card filter-card" aria-label="Filters">
        <div className="filters filters-wide">
          <div className="filter">
            <Bi en="Search" ar="بحث" />
            <span className="filter-search">
              <IconSearch />
              <input
                type="search"
                aria-label="Search by number or customer"
                placeholder={t('Number or customer', 'الرقم أو العميل')}
                value={filters.q}
                onChange={(e) => set('q', e.target.value)}
              />
            </span>
          </div>
          <div className="filter">
            <Bi en="Document" ar="المستند" />
            <Dropdown label="Document" value={filters.docType} onChange={(v) => set('docType', v)} options={DOC_CHOICES} />
          </div>
          <div className="filter">
            <Bi en="Type" ar="النوع" />
            <Dropdown label="Type" value={filters.type} onChange={(v) => set('type', v)} options={TYPE_CHOICES} />
          </div>
          <div className="filter">
            <Bi en="Status" ar="الحالة" />
            <Dropdown label="Status" value={filters.status} onChange={(v) => set('status', v)} options={STATUS_CHOICES} />
          </div>
          <div className="filter-dates">
            <label className="filter">
              <Bi en="From" ar="من" />
              <input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} />
            </label>
            <label className="filter">
              <Bi en="To" ar="إلى" />
              <input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} />
            </label>
          </div>
          <div className="filter-dates">
            <label className="filter">
              <Bi en="Amount from (SAR)" ar="المبلغ من (ر.س)" />
              <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={filters.minAmount} onChange={(e) => set('minAmount', e.target.value)} />
            </label>
            <label className="filter">
              <Bi en="Amount to (SAR)" ar="المبلغ إلى (ر.س)" />
              <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="0.00" value={filters.maxAmount} onChange={(e) => set('maxAmount', e.target.value)} />
            </label>
          </div>
        </div>
        <div className="filter-foot">
          {filtered ? (
            <button type="button" onClick={() => { setFilters(EMPTY); setPage(1); }}>
              <Bi en="Clear filters" ar="مسح عوامل التصفية" />
            </button>
          ) : <span />}
          {canExport && (
            <a className="button-link" href={files.invoicesExport({ ...query })} download>
              <IconDownload /> <Bi en="Export to Excel" ar="تصدير إلى Excel" />
            </a>
          )}
        </div>
        {data && (
          <p className="document-count">
            <Bi en={`${data.total} ${data.total === 1 ? 'document' : 'documents'}`} ar={`عدد المستندات: ${data.total}`} />
          </p>
        )}
      </section>

      <section className="card items-card documents" aria-label="Invoice list">
        {list.status === 'loading' && !data && <LoadingState noun={{ en: 'invoices', ar: 'الفواتير' }} />}
        {list.status === 'error' && <ErrorState noun={{ en: 'invoices', ar: 'الفواتير' }} error={list.error} onRetry={list.reload} />}
        {data && data.invoices.length === 0 && (
          filtered ? (
            <div className="empty-state"><Bi en="No documents match these filters." ar="لا توجد مستندات مطابقة." /></div>
          ) : (
            <EmptyState
              title={{ en: 'No invoices yet', ar: 'لا توجد فواتير بعد' }}
              hint={{
                en: canCreate ? 'Create your first invoice to see it here.' : 'Invoices will appear here once they are created.',
                ar: canCreate ? 'أنشئ أول فاتورة لتظهر هنا.' : 'ستظهر الفواتير هنا بعد إنشائها.',
              }}
              action={canCreate && <button type="button" className="new-invoice" onClick={() => navigate('/invoices/new')}><IconPlus /> <Bi en="New invoice" ar="فاتورة جديدة" /></button>}
            />
          )
        )}
        {data && data.invoices.length > 0 && (
          <>
            <div className="items-scroll" style={{ opacity: list.status === 'loading' ? 0.6 : 1 }}>
              <table>
                <thead>
                  <tr>
                    <th><Bi en="Number" ar="الرقم" /></th>
                    <th><Bi en="Type" ar="النوع" /></th>
                    <th><Bi en="Customer" ar="العميل" /></th>
                    <th><Bi en="Date" ar="التاريخ" /></th>
                    {user.role !== 'cashier' && <th><Bi en="Created by" ar="أنشأها" /></th>}
                    <th className="num"><Bi en="Total" ar="الإجمالي" /></th>
                    <th><Bi en="Status" ar="الحالة" /></th>
                    <th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {data.invoices.map((inv) => (
                    <tr key={inv.id}>
                      <td>
                        <Link to={`/invoices/${inv.id}`} className="recent-number">
                          {inv.status === 'draft' ? <Bi en="Draft" ar="مسودة" /> : inv.number}
                        </Link>
                      </td>
                      <td className="muted"><Bi {...typeLabel(inv.docType, inv.invoiceType)} /></td>
                      <td>
                        {inv.customerNameEn || inv.customerNameAr ? (
                          <Name className="item-name" en={inv.customerNameEn || inv.customerNameAr} ar={inv.customerNameAr} />
                        ) : (
                          <span className="muted"><Bi en="Walk-in customer" ar="عميل عابر" /></span>
                        )}
                      </td>
                      <td className="muted">{inv.status === 'draft' ? '—' : riyadhDate(inv.date)}</td>
                      {user.role !== 'cashier' && <td className="muted" dir="ltr">{inv.createdByEmail || '—'}</td>}
                      <td className="num strong">{inv.docType === 'credit_note' ? '−' : ''}{sar(inv.grandTotal)}</td>
                      <td><StatusBadge status={shownStatus(inv)} /></td>
                      <td>
                        <div className="item-actions">
                          <Link to={`/invoices/${inv.id}`} title={t('View invoice', 'عرض الفاتورة')} aria-label={`View ${inv.number || 'draft'}`}>
                            <IconEye />
                          </Link>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {pages > 1 && (
              <nav className="pager" aria-label="Pages">
                <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}><Bi en="Previous" ar="السابق" /></button>
                <span><Bi en={`Page ${page} of ${pages}`} ar={`صفحة ${page} من ${pages}`} /></span>
                <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}><Bi en="Next" ar="التالي" /></button>
              </nav>
            )}
          </>
        )}
      </section>
    </div>
  );
}
