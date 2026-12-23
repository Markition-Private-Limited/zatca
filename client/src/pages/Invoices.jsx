import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData, INVOICE_STATUSES, INVOICE_TYPES } from '../context/DemoDataContext.jsx';
import InvoiceTable from '../components/InvoiceTable.jsx';
import Dropdown from '../components/Dropdown.jsx';
import { IconPlus, IconSearch, IconDownload } from '../components/icons.jsx';
import InvoiceModal from '../components/InvoiceModal.jsx';
import { isViewer } from '../access.js';

export default function Invoices() {
  const { user } = useAuth();
  const { invoices } = useDemoData();
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') || '');
  const [status, setStatus] = useState('');
  const [type, setType] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showModal, setShowModal] = useState(false);

  const readOnly = isViewer(user.role);
  const companyComplete = user.company.isProfileComplete;

  const scoped = useMemo(() => {
    if (user.role === 'cashier') {
      return invoices.filter((inv) => inv.createdBy === user.email);
    }
    return invoices;
  }, [invoices, user]);

  const filtered = scoped.filter((inv) => {
    if (search && !`${inv.number} ${inv.customerName}`.toLowerCase().includes(search.toLowerCase())) return false;
    if (status && inv.status !== status) return false;
    if (type && inv.type !== type) return false;
    if (from && new Date(inv.issueDate) < new Date(from)) return false;
    if (to && new Date(inv.issueDate) > new Date(to)) return false;
    return true;
  });

  return (
    <div className="content wide-content">
      <div className="dash-header invoices-header">
        <div>
          <h1 className="page-title">Invoices</h1>
          <p className="page-subtitle">
            {user.role === 'cashier' ? 'Invoices you created.' : 'Create, track, and manage your tax invoices.'}
          </p>
        </div>
        <div className="dash-actions">
          <button
            type="button"
            className="new-invoice"
            disabled={readOnly || !companyComplete}
            title={!companyComplete ? 'Complete your company profile before creating invoices.' : ''}
            onClick={() => setShowModal(true)}
          >
            <IconPlus /> New invoice
          </button>
        </div>
      </div>

      {!companyComplete && (
        <div className="error" style={{ marginBottom: 16 }}>
          Your company profile is incomplete — invoice creation is disabled until it's complete.
        </div>
      )}
      {readOnly && (
        <div className="readonly-banner">You have read-only access to invoices.</div>
      )}

      <section className="card recent-card invoice-list">
        <div className="filters">
          <div className="filter">
            Find invoices
            <span className="filter-search">
              <IconSearch />
              <input
                type="search"
                aria-label="Find invoices"
                placeholder="Number or customer"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </span>
          </div>
          <div className="filter">
            Status
            <Dropdown
              label="Status"
              value={status}
              onChange={setStatus}
              options={[{ value: '', label: 'All statuses' }, ...INVOICE_STATUSES]}
            />
          </div>
          <div className="filter">
            Type
            <Dropdown
              label="Type"
              value={type}
              onChange={setType}
              options={[
                { value: '', label: 'All types' },
                ...INVOICE_TYPES.map((t) => ({ value: t, label: t.replace(' Tax Invoice', '') })),
              ]}
            />
          </div>
          <label className="filter">
            From
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="filter">
            To
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button type="button" className="export-csv" onClick={() => alert('Demo only: CSV export is not implemented yet.')}>
            <IconDownload /> Export CSV
          </button>
        </div>
        <p className="invoice-count">
          {filtered.length} {filtered.length === 1 ? 'invoice' : 'invoices'}
        </p>
        <InvoiceTable invoices={filtered} emptyText="No invoices match these filters." />
      </section>
      <p className="prototype-note">Sample data and changes are only kept for this session.</p>

      {showModal && <InvoiceModal onClose={() => setShowModal(false)} />}
    </div>
  );
}
