import { useText } from '../context/LanguageContext.jsx';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { SampleDataNotice } from '../components/RecordStates.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { isThisMonth, salesTotals } from '../invoicing.js';
import { Bi, BiLines, PageTitle } from '../components/Bilingual.jsx';
import Dropdown from '../components/Dropdown.jsx';
import RecentInvoices from '../components/RecentInvoices.jsx';
import SalesVatChart from '../components/SalesVatChart.jsx';
import { IconShield, IconArrowRight, IconCalendar, IconPlus, IconWallet, IconPercent, IconDocument, IconUsers, IconTrend } from '../components/icons.jsx';

const PERIODS = [
  { value: 'This month', label: <Bi en="This month" ar="هذا الشهر" /> },
  { value: 'Last month', label: <Bi en="Last month" ar="الشهر الماضي" /> },
  { value: 'Two months ago', label: <Bi en="Two months ago" ar="قبل شهرين" /> },
];
const MONTHS = [
  { en: 'Jul', ar: 'يوليو' },
  { en: 'Aug', ar: 'أغسطس' },
  { en: 'Sept', ar: 'سبتمبر' },
  { en: 'Oct', ar: 'أكتوبر' },
  { en: 'Nov', ar: 'نوفمبر' },
  { en: 'Dec', ar: 'ديسمبر' },
];
// Demo six-month trend — illustrative only, not derived from real ledger data yet.
const DEMO_SALES_TREND = [18170, 29210, 33860, 37940, 35980, 49910];
const DEMO_VAT_TREND = [2370, 3810, 4430, 4960, 4700, 6510];

const amount = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function StatCard({ icon, iconBg, iconColor, trend, en, ar, value, unit, prior }) {
  return (
    <section className="stat-card">
      <div className="stat-top">
        <span className="stat-icon" style={{ background: iconBg, color: iconColor }}>
          {icon}
        </span>
        {trend && (
          <span className="stat-trend">
            <IconTrend /> <bdi dir="ltr">{trend}</bdi>
          </span>
        )}
      </div>
      <h2 className="stat-label"><Bi en={en} ar={ar} /></h2>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      <p className="stat-compare">
        <BiLines
          en={`vs. ${prior}${unit ? ' SAR' : ''} prior month`}
          ar={`مقابل ${prior}${unit ? ' ر.س' : ''} في الشهر السابق`}
        />
      </p>
    </section>
  );
}

export default function Dashboard() {
  const t = useText();
  const { user } = useAuth();
  const { invoices, customers } = useDemoData();
  const [period, setPeriod] = useState(PERIODS[0].value);
  const navigate = useNavigate();

  const canCreateInvoice = ['owner', 'accountant', 'cashier'].includes(user.role);
  const firstName = user.email.split('@')[0];

  const scopedInvoices = useMemo(
    () => (user.role === 'cashier' ? invoices.filter((i) => i.createdBy === user.email) : invoices),
    [invoices, user]
  );

  // the same figures as the Invoices page: issued and paid only, after credit notes
  const { sales: totalSales, vat: totalVat, count: issued } = salesTotals(scopedInvoices.filter(isThisMonth));
  const activeCustomers = customers.filter((c) => !c.deleted).length;

  return (
    <div className="content wide-content dashboard">
      <SampleDataNotice
        en="The figures on this page are sample data, not your company’s."
        ar="الأرقام في هذه الصفحة بيانات تجريبية وليست أرقام شركتك."
      />
      <div className="dash-header">
        <PageTitle
          eyebrow={{ en: 'Workspace overview', ar: 'نظرة عامة على مساحة العمل' }}
          en={`Welcome back, ${firstName}`}
          ar={`مرحبًا بعودتك، ${firstName}`}
          sub="Here's what's happening with your invoicing today."
          subAr="إليك مستجدات فواتيرك اليوم."
        />
        <div className="dash-actions">
          <Dropdown label="Dashboard month" icon={<IconCalendar />} options={PERIODS} value={period} onChange={setPeriod} />
          {canCreateInvoice && (
            <button
              type="button"
              className="new-invoice"
              disabled={!user.company.isProfileComplete}
              title={!user.company.isProfileComplete ? t('Complete your company profile first.', 'أكمل ملف الشركة أولًا.') : ''}
              onClick={() => navigate('/invoices/new')}
            >
              <IconPlus /> <Bi en="New invoice" ar="فاتورة جديدة" />
            </button>
          )}
        </div>
      </div>

      {!user.company.isProfileComplete && (
        <div className="error" style={{ marginTop: 16 }}>
          <BiLines
            en={<>Your company profile is incomplete. <Link to="/company-setup">Complete it</Link> before creating invoices.</>}
            ar={<>ملف الشركة غير مكتمل. <Link to="/company-setup">أكمله</Link> قبل إنشاء الفواتير.</>}
          />
        </div>
      )}

      <div className="stat-grid">
        <StatCard
          icon={<IconWallet />}
          iconBg="#f0e9ff"
          iconColor="#673acd"
          trend="+36.5%"
          value={amount(totalSales)}
          unit="SAR"
          en="Total sales"
          ar="إجمالي المبيعات"
          prior={amount(totalSales * 0.73)}
        />
        <StatCard
          icon={<IconPercent />}
          iconBg="#e8f1ff"
          iconColor="#315fa7"
          trend="+36.5%"
          value={amount(totalVat)}
          unit="SAR"
          en="VAT collected"
          ar="الضريبة المحصّلة"
          prior={amount(totalVat * 0.73)}
        />
        <StatCard
          icon={<IconDocument />}
          iconBg="#e3f6f0"
          iconColor="#207359"
          trend={issued > 0 ? '+500.0%' : undefined}
          value={String(issued)}
          en="Invoices issued"
          ar="الفواتير الصادرة"
          prior={1}
        />
        {user.role !== 'cashier' && (
          <StatCard
            icon={<IconUsers />}
            iconBg="#fcecf4"
            iconColor="#9b416b"
            trend="+25.0%"
            value={String(activeCustomers)}
            en="Active customers"
            ar="العملاء النشطون"
            prior={Math.max(activeCustomers - 1, 0)}
          />
        )}
      </div>

      <div className="dash-grid" style={{ marginTop: 20 }}>
        <div className="card" style={{ marginTop: 0 }}>
          <h3><Bi en="Sales &amp; VAT overview" ar="نظرة عامة على المبيعات والضريبة" /></h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2, marginBottom: 14 }}>
            <BiLines
              en="Six-month trend by issue date · SAR (demo data)"
              ar="اتجاه ستة أشهر حسب تاريخ الإصدار (بيانات تجريبية)"
            />
          </p>
          <SalesVatChart months={MONTHS} sales={DEMO_SALES_TREND} vat={DEMO_VAT_TREND} />
        </div>

        <section className="card zatca-card">
          <svg aria-hidden="true" viewBox="0 0 180 146" className="zatca-watermark" fill="none">
            <path
              d="M121 2 178 25v31c0 43-33 69-57 81-24-12-57-38-57-81V25zM121 18l43 17v23c0 32-25 52-43 62-18-10-43-30-43-62V35zM121 34l29 12v15c0 21-16 37-29 44-13-7-29-23-29-44V46z"
              stroke="currentColor"
              strokeWidth="2"
            />
          </svg>
          <div className="zatca-top">
            <span className="zatca-mini-icon">
              <IconShield />
            </span>
            <span className="zatca-phase"><Bi en="Phase 1" ar="المرحلة الأولى" /></span>
          </div>
          <h3 className="zatca-title"><Bi en="ZATCA status" ar="حالة الفوترة الإلكترونية" /></h3>
          <p className="zatca-sub"><Bi en="Generation phase active" ar="مرحلة الإصدار سارية" /></p>
          <div className="zatca-callout">
            <BiLines
              en="Set up Phase 2 to connect your workspace to ZATCA for clearance and reporting."
              ar="قم بإعداد المرحلة الثانية (الربط والتكامل) لربط مساحة العمل بهيئة الزكاة والضريبة والجمارك من أجل الاعتماد والإبلاغ."
            />
          </div>
          {user.role === 'owner' && (
            <Link to="/zatca-settings" className="zatca-link">
              <Bi en="Set up Phase 2" ar="إعداد المرحلة الثانية" /> <IconArrowRight />
            </Link>
          )}
        </section>
      </div>

      <RecentInvoices invoices={scopedInvoices} ownOnly={user.role === 'cashier'} />
      <p className="prototype-note">
        <BiLines
          en="Sample data and changes are only kept for this session."
          ar="هذه بيانات تجريبية، ولا تُحفظ التغييرات إلا خلال هذه الجلسة."
        />
      </p>

    </div>
  );
}
