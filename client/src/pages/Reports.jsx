import { useMemo, useState } from 'react';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { dayOf, salesTotals } from '../invoicing.js';
import StatusBadge from '../components/StatusBadge.jsx';

export default function Reports() {
  const { invoices } = useDemoData();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const filtered = useMemo(
    () =>
      invoices.filter((inv) => {
        const day = dayOf(inv.issueDate); // whole days, so the "to" date is included
        if (from && day < from) return false;
        if (to && day > to) return false;
        return true;
      }),
    [invoices, from, to]
  );

  const totals = useMemo(() => salesTotals(filtered), [filtered]);

  return (
    <div className="content wide-content">
      <div className="eyebrow">Workspace</div>
      <h1 className="page-title">Reports</h1>
      <p className="page-subtitle">VAT summary and invoice register for a selected date range.</p>

      <div className="toolbar">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title="From date" />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} title="To date" />
        <div className="spacer" />
        <button className="secondary" onClick={() => alert('Demo only: export is not implemented yet.')}>
          Export VAT summary
        </button>
        <button className="secondary" onClick={() => alert('Demo only: export is not implemented yet.')}>
          Export register (CSV)
        </button>
      </div>

      <div className="row" style={{ marginTop: 18 }}>
        <div className="card" style={{ marginTop: 0 }}>
          <h3>Total sales</h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.sales.toFixed(2)} SAR</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <h3>VAT (demo estimate)</h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.vat.toFixed(2)} SAR</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <h3>Invoice count</h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.count}</div>
        </div>
      </div>

      <div className="card">
        <h3>Invoice register</h3>
        <table>
          <thead>
            <tr>
              <th>Invoice #</th>
              <th>Customer</th>
              <th>Type</th>
              <th>Issue date</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Amount (SAR)</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.number}</td>
                <td>{inv.customer.name}</td>
                <td>{inv.type}</td>
                <td>{new Date(inv.issueDate).toLocaleDateString()}</td>
                <td>
                  <StatusBadge status={inv.status} />
                </td>
                <td style={{ textAlign: 'right' }}>{inv.amount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="empty-state">No invoices in this range.</div>}
      </div>

      <p className="disclaimer" style={{ marginTop: 4 }}>
        Drafts and void documents are listed but not counted. Figures are demo estimates, not a final or ZATCA-authoritative VAT return.
      </p>
    </div>
  );
}
