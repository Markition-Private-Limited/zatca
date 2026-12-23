import { useEffect, useState } from 'react';
import Modal from './Modal.jsx';
import StatusBadge from './StatusBadge.jsx';
import { IconMore } from './icons.jsx';

const isDraft = (inv) => inv.status === 'Draft';
const shortType = (type) => type.replace(' Tax Invoice', '');
const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const issueDate = (inv) =>
  isDraft(inv) || !inv.issueDate
    ? '—'
    : new Date(inv.issueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export default function InvoiceTable({ invoices, emptyText }) {
  const [open, setOpen] = useState(null);
  const [menu, setMenu] = useState(null);

  const toggleMenu = (inv, event) => {
    if (menu?.inv.id === inv.id) return setMenu(null);
    const r = event.currentTarget.getBoundingClientRect();
    const fitsBelow = window.innerHeight - r.bottom > 100;
    setMenu({
      inv,
      style: {
        right: document.documentElement.clientWidth - r.right,
        ...(fitsBelow ? { top: r.bottom + 4 } : { bottom: window.innerHeight - r.top + 4 }),
      },
    });
  };

  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const onPointer = (e) => !e.target.closest('.row-menu, .recent-more') && close();
    const onKey = (e) => e.key === 'Escape' && close();
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menu]);

  return (
    <>
      <table>
        <thead>
          <tr>
            <th>Invoice</th>
            <th>Customer</th>
            <th className="col-type">Type</th>
            <th className="col-date">Issue date</th>
            <th>Status</th>
            <th className="col-amount">Amount</th>
            <th className="col-actions" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {invoices.map((inv) => (
            <tr key={inv.id}>
              <td>
                <button type="button" className="recent-number" onClick={() => setOpen(inv)}>
                  {isDraft(inv) ? 'Draft' : inv.number}
                </button>
              </td>
              <td>{inv.customerName}</td>
              <td className="col-type muted">{shortType(inv.type)}</td>
              <td className="col-date muted">{issueDate(inv)}</td>
              <td>
                <StatusBadge status={inv.status} />
              </td>
              <td className="col-amount">
                <span className="muted">SAR</span> {money(inv.amount)}
              </td>
              <td className="col-actions">
                <button
                  type="button"
                  className="recent-more"
                  onClick={(e) => toggleMenu(inv, e)}
                  aria-label={`Actions for ${inv.number}`}
                  aria-expanded={menu?.inv.id === inv.id}
                >
                  <IconMore />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {invoices.length === 0 && <div className="empty-state">{emptyText}</div>}

      {menu && (
        <div className="row-menu" style={menu.style}>
          <button
            type="button"
            onClick={() => {
              setOpen(menu.inv);
              setMenu(null);
            }}
          >
            View details
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(menu.inv.number);
              setMenu(null);
            }}
          >
            Copy invoice number
          </button>
        </div>
      )}

      {open && (
        <Modal title={open.number} subtitle={open.customerName} onClose={() => setOpen(null)}>
          <dl className="recent-details">
            <dt>Type</dt>
            <dd>{open.type}</dd>
            <dt>Issue date</dt>
            <dd>{issueDate(open)}</dd>
            <dt>Status</dt>
            <dd>
              <StatusBadge status={open.status} />
            </dd>
            <dt>Amount</dt>
            <dd>SAR {money(open.amount)}</dd>
          </dl>
        </Modal>
      )}
    </>
  );
}
