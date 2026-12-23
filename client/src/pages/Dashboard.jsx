import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import Dropdown from '../components/Dropdown.jsx';
import RecentInvoices from '../components/RecentInvoices.jsx';
import SalesVatChart from '../components/SalesVatChart.jsx';
import InvoiceModal from '../components/InvoiceModal.jsx';
import { IconShield, IconArrowRight, IconCalendar, IconPlus } from '../components/icons.jsx';

const PERIODS = ['This month', 'Last month', 'Two months ago'];
const MONTHS = ['Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'];
// Demo six-month trend — illustrative only, not derived from real ledger data yet.
const DEMO_SALES_TREND = [18170, 29210, 33860, 37940, 35980, 49910];
const DEMO_VAT_TREND = [2370, 3810, 4430, 4960, 4700, 6510];

function StatCard({ icon, iconBg, iconColor, trend, label, value, unit, compare }) {
  return (
    <div className="stat-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div className="stat-icon" style={{ background: iconBg, color: iconColor }}>
          {icon}
        </div>
        {trend && <span className="stat-trend">↗ {trend}</span>}
      </div>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      <div className="stat-label">{label}</div>
      {compare && <div className="stat-compare">{compare}</div>}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const { invoices, customers } = useDemoData();
  const [period, setPeriod] = useState(PERIODS[0]);
  const [showModal, setShowModal] = useState(false);

  const canCreateInvoice = ['owner', 'accountant', 'cashier'].includes(user.role);
  const firstName = user.email.split('@')[0];

  const scopedInvoices = useMemo(
    () => (user.role === 'cashier' ? invoices.filter((i) => i.createdBy === user.email) : invoices),
    [invoices, user]
  );

  const totalSales = scopedInvoices.reduce((sum, i) => sum + Math.max(i.amount, 0), 0);
  const totalVat = totalSales * 0.15;

  return (
    <div className="content wide-content">
      <div className="dash-header">
        <div>
          <div className="eyebrow">Workspace overview</div>
          <h1 className="page-title">Welcome back, {firstName}</h1>
          <p className="page-subtitle">Here's what's happening with your invoicing today.</p>
        </div>
        <div className="dash-actions">
          <Dropdown label="Dashboard month" icon={<IconCalendar />} options={PERIODS} value={period} onChange={setPeriod} />
          {canCreateInvoice && (
            <button
              type="button"
              className="new-invoice"
              disabled={!user.company.isProfileComplete}
              title={!user.company.isProfileComplete ? 'Complete your company profile first.' : ''}
              onClick={() => setShowModal(true)}
            >
              <IconPlus /> New invoice
            </button>
          )}
        </div>
      </div>

      {!user.company.isProfileComplete && (
        <div className="error" style={{ marginTop: 16 }}>
          Your company profile is incomplete. <Link to="/company-setup">Complete it</Link> before creating invoices.
        </div>
      )}

      <div className="row" style={{ marginTop: 24 }}>
        <StatCard
          icon="💼"
          iconBg="var(--purple-tint)"
          iconColor="var(--purple)"
          trend="+36.5%"
          value={totalSales.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="SAR"
          label="Total sales"
          compare={`vs. ${(totalSales * 0.73).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR prior month`}
        />
        <StatCard
          icon="%"
          iconBg="#e8f0fd"
          iconColor="#2563eb"
          trend="+36.5%"
          value={totalVat.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          unit="SAR"
          label="VAT collected"
          compare={`vs. ${(totalVat * 0.73).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} SAR prior month`}
        />
        <StatCard
          icon="📄"
          iconBg="#e8f7ee"
          iconColor="#1a7a42"
          trend={scopedInvoices.length > 0 ? '+500.0%' : undefined}
          value={String(scopedInvoices.length)}
          label="Invoices issued"
          compare="vs. 1 prior month"
        />
        {user.role !== 'cashier' && (
          <StatCard
            icon="👥"
            iconBg="#fdecf2"
            iconColor="#be185d"
            trend="+25.0%"
            value={String(customers.length)}
            label="Active customers"
            compare={`vs. ${Math.max(customers.length - 1, 0)} prior month`}
          />
        )}
      </div>

      <div className="dash-grid" style={{ marginTop: 20 }}>
        <div className="card" style={{ marginTop: 0 }}>
          <h3>Sales &amp; VAT overview</h3>
          <p style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2, marginBottom: 14 }}>
            Six-month trend by issue date · SAR (demo data)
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
            <span className="zatca-phase">Phase 1</span>
          </div>
          <h3 className="zatca-title">ZATCA status</h3>
          <p className="zatca-sub">Generation phase active</p>
          <div className="zatca-callout">
            Set up Phase 2 to connect your workspace to ZATCA for clearance and reporting.
          </div>
          {user.role === 'owner' && (
            <Link to="/zatca-settings" className="zatca-link">
              Set up Phase 2 <IconArrowRight />
            </Link>
          )}
        </section>
      </div>

      <RecentInvoices invoices={scopedInvoices} ownOnly={user.role === 'cashier'} />
      <p className="prototype-note">Sample data and changes are only kept for this session.</p>

      {showModal && <InvoiceModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
