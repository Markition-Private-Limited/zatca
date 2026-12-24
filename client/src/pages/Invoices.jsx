import { useText } from '../context/LanguageContext.jsx';
import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData, INVOICE_STATUSES, INVOICE_TYPES } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import { dayOf, isThisMonth, issueDate, money, salesTotals } from '../invoicing.js';
import Dropdown from '../components/Dropdown.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { Ar, Bi, BiLines, PageTitle, STATUS_LABELS, TYPE_LABELS, En, Name } from '../components/Bilingual.jsx';
import { IconPlus, IconSearch, IconDownload, IconReceipt, IconDocument, IconCalendar, IconEye } from '../components/icons.jsx';

const choices = (all, values, labels) => [
  { value: '', label: <Bi {...all} /> },
  ...values.map((value) => ({ value, label: <Bi {...labels[value]} /> })),
];
const STATUS_CHOICES = choices({ en: 'All statuses', ar: 'جميع الحالات' }, INVOICE_STATUSES, STATUS_LABELS);
const TYPE_CHOICES = choices({ en: 'All types', ar: 'جميع الأنواع' }, INVOICE_TYPES, TYPE_LABELS);

const MonthCard = ({ en, ar, icon, children, hint }) => (
  <section className="card month-card">
    <div>
      <h2><En>{en}</En><Ar>{ar}</Ar></h2>
      <p className="month-value">{children}</p>
      {hint && <p className="month-hint">{hint}</p>}
    </div>
    <span className="month-icon">{icon}</span>
  </section>
);

// "SAR 4,715.00" with the currency smaller than the figure
const Amount = ({ value }) => {
  const [currency, figure] = money(value).split(' ');
  return <><span>{currency}</span> {figure}</>;
};

export default function Invoices() {
  const t = useText();
  const { user } = useAuth();
  const { invoices, customers } = useDemoData();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showVoid, setShowVoid] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();

  const readOnly = isViewer(user.role);
  const companyComplete = user.company.isProfileComplete;
  const cashier = user.role === 'cashier';

  const scoped = useMemo(
    () => (cashier ? invoices.filter((inv) => inv.createdBy === user.email) : invoices),
    [invoices, cashier, user.email]
  );
  const month = salesTotals(scoped.filter(isThisMonth));

  const filtered = scoped.filter((inv) => {
    // void documents stay hidden until they are asked for, here or with the status filter
    if (inv.status === 'Cancelled' && !showVoid && status !== 'Cancelled') return false;
    // a renamed customer is found by the new name too, or their invoice history would come up empty
    const renamed = customers.find((c) => c.id === inv.customer.id)?.name;
    const text = [inv.number, inv.customer.name, inv.customer.nameAr, renamed].join(' ').toLowerCase();
    if (!text.includes(search.trim().toLowerCase())) return false;
    if (status && inv.status !== status) return false;
    if (type && inv.type !== type) return false;
    const day = dayOf(inv.issueDate); // whole days, so the "to" date is included
    if (from && day < from) return false;
    if (to && day > to) return false;
    return true;
  });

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
            disabled={readOnly || !companyComplete}
            title={!companyComplete ? t('Complete your company profile before creating invoices.', 'أكمل ملف الشركة قبل إنشاء الفواتير') : ''}
            onClick={() => navigate('/invoices/new')}
          >
            <IconPlus /> <Bi en="New invoice" ar="فاتورة جديدة" />
          </button>
        </div>
      </div>

      {!companyComplete && (
        <div className="error" style={{ margin: '0 0 16px' }}>
          <BiLines
            en="Your company profile is incomplete — invoice creation is disabled until it's complete."
            ar="ملف الشركة غير مكتمل، ولا يمكن إنشاء الفواتير حتى يكتمل."
          />
        </div>
      )}
      {readOnly && (
        <div className="readonly-banner" style={{ margin: '0 0 16px' }}>
          <BiLines en="You have read-only access to invoices." ar="لديك صلاحية الاطلاع فقط على الفواتير." />
        </div>
      )}

      <div className="month-cards">
        <MonthCard
          en="Sales this month"
          ar="مبيعات هذا الشهر"
          icon={<IconReceipt />}
          hint={<Bi en="Including VAT, after credit notes" ar="شاملة الضريبة، بعد خصم الإشعارات الدائنة" />}
        >
          <Amount value={month.sales} />
        </MonthCard>
        <MonthCard en="VAT this month" ar="ضريبة هذا الشهر" icon={<IconDocument />}>
          <Amount value={month.vat} />
        </MonthCard>
        <MonthCard
          en="Documents this month"
          ar="مستندات هذا الشهر"
          icon={<IconCalendar />}
          hint={<Bi en="Invoices, credit and debit notes" ar="الفواتير والإشعارات الدائنة والمدينة" />}
        >
          {month.count}
        </MonthCard>
      </div>

      <section className="card filter-card" aria-label="Filters">
        <div className="filters">
          <div className="filter">
            <Bi en="Search" ar="بحث" />
            <span className="filter-search">
              <IconSearch />
              <input
                type="search"
                aria-label="Search by number or customer"
                placeholder={t('Number or customer', 'الرقم أو العميل')}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </div>
          <div className="filter">
            <Bi en="Status" ar="الحالة" />
            <Dropdown label="Status" value={status} onChange={setStatus} options={STATUS_CHOICES} />
          </div>
          <div className="filter">
            <Bi en="Type" ar="النوع" />
            <Dropdown label="Type" value={type} onChange={setType} options={TYPE_CHOICES} />
          </div>
          <div className="filter-dates">
            <label className="filter">
              <Bi en="From" ar="من" />
              <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="filter">
              <Bi en="To" ar="إلى" />
              <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
        </div>
        <div className="filter-foot">
          <label>
            <input type="checkbox" checked={showVoid} onChange={(e) => setShowVoid(e.target.checked)} />
            <Bi en="Show void" ar="عرض الملغاة" />
          </label>
          <button
            type="button"
            onClick={() => toast({ info: true, en: "Export to Excel isn't available yet", ar: 'التصدير إلى Excel غير متاح بعد' })}
          >
            <IconDownload /> <Bi en="Export to Excel" ar="تصدير إلى Excel" />
          </button>
        </div>
        <p className="document-count">
          <Bi en={`${filtered.length} ${filtered.length === 1 ? 'document' : 'documents'}`} ar={`عدد المستندات: ${filtered.length}`} />
        </p>
      </section>

      <section className="card items-card documents" aria-label="Invoice list">
        <div className="items-scroll">
          <table>
            <thead>
              <tr>
                <th><Bi en="Number" ar="الرقم" /></th>
                <th><Bi en="Type" ar="النوع" /></th>
                <th><Bi en="Customer" ar="العميل" /></th>
                <th><Bi en="Date" ar="التاريخ" /></th>
                <th className="num"><Bi en="Total" ar="الإجمالي" /></th>
                <th><Bi en="Status" ar="الحالة" /></th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((inv) => (
                <tr key={inv.id}>
                  <td>
                    <Link to={`/invoices/${inv.id}`} className="recent-number">
                      {inv.status === 'Draft' ? <Bi {...STATUS_LABELS.Draft} /> : inv.number}
                    </Link>
                  </td>
                  <td className="muted"><Bi {...TYPE_LABELS[inv.type]} /></td>
                  <td>
                    <Name className="item-name" en={inv.customer.name} ar={inv.customer.nameAr} />
                  </td>
                  <td className="muted">{issueDate(inv)}</td>
                  <td className="num strong">{money(inv.amount)}</td>
                  <td><StatusBadge status={inv.status} /></td>
                  <td>
                    <div className="item-actions">
                      <Link to={`/invoices/${inv.id}`} title={t('View invoice', 'عرض الفاتورة')} aria-label={`View ${inv.number}`}>
                        <IconEye />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filtered.length === 0 && (
          <div className="empty-state"><Bi en="No documents match these filters." ar="لا توجد مستندات مطابقة." /></div>
        )}
      </section>
      <p className="prototype-note">
        <BiLines en="Sample data and changes are only kept for this session." ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة." />
      </p>
    </div>
  );
}
