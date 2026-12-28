import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import StatusBadge from './StatusBadge.jsx';
import { Ar, Bi, STATUS_LABELS, TYPE_LABELS, Name } from './Bilingual.jsx';
import { issueDate } from '../invoicing.js';
import { IconMore } from './icons.jsx';

const shortType = (type) => type.replace(' Tax Invoice', '');
const money = (n) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export default function InvoiceTable({ invoices, emptyText }) {
  const navigate = useNavigate();
  const [menu, setMenu] = useState(null);

  const toggleMenu = (inv, event) => {
    if (menu?.inv.id === inv.id) return setMenu(null);
    const r = event.currentTarget.getBoundingClientRect();
    const fitsBelow = window.innerHeight - r.bottom > 100;
    setMenu({
      inv,
      style: {
        ...(document.documentElement.dir === 'rtl' ? { left: r.left } : { right: document.documentElement.clientWidth - r.right }),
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
            <th><Bi en="Invoice" ar="الفاتورة" /></th>
            <th><Bi en="Customer" ar="العميل" /></th>
            <th className="col-type"><Bi en="Type" ar="النوع" /></th>
            <th className="col-date"><Bi en="Issue date" ar="تاريخ الإصدار" /></th>
            <th><Bi en="Status" ar="الحالة" /></th>
            <th className="col-amount"><Bi en="Amount" ar="المبلغ" /></th>
            <th className="col-actions" aria-label="Actions" />
          </tr>
        </thead>
        <tbody>
          {invoices.map((inv) => (
            <tr key={inv.id}>
              <td>
                <Link to={`/invoices/${inv.id}`} className="recent-number">
                  {inv.status === 'Draft' ? <Bi {...STATUS_LABELS.Draft} /> : inv.number}
                </Link>
              </td>
              <td>
                <Name en={inv.customer.name} ar={inv.customer.nameAr} />
              </td>
              <td className="col-type muted">
                {shortType(inv.type)}
                <span className="sub"><Ar>{TYPE_LABELS[inv.type].ar}</Ar></span>
              </td>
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
          <button type="button" onClick={() => navigate(`/invoices/${menu.inv.id}`)}>
            <Bi en="View details" ar="عرض التفاصيل" />
          </button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(menu.inv.number);
              setMenu(null);
            }}
          >
            <Bi en="Copy invoice number" ar="نسخ رقم الفاتورة" />
          </button>
        </div>
      )}
    </>
  );
}
