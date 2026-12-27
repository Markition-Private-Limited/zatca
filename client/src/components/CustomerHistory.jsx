// A customer's real documents, newest first, with a link to each. (The demo site keeps its own button instead.)
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useLoad } from '../data/useLoad.js';
import { riyadhDate, sar, STATUS_KEY, typeLabel } from '../data/invoiceFormat.js';
import StatusBadge from './StatusBadge.jsx';
import { Bi, BiLines } from './Bilingual.jsx';
import { ErrorState, LoadingState } from './RecordStates.jsx';

export default function CustomerHistory({ customerId }) {
  const load = useLoad(() => api.customerInvoices(customerId), [customerId]);
  return (
    <section className="customer-history">
      <h3><Bi en="Invoice history" ar="سجل الفواتير" /></h3>
      {load.status === 'loading' && <LoadingState noun={{ en: 'invoices', ar: 'الفواتير' }} />}
      {load.status === 'error' && <ErrorState noun={{ en: 'invoices', ar: 'الفواتير' }} error={load.error} onRetry={load.reload} />}
      {load.status === 'ready' && load.data.invoices.length === 0 && (
        <p className="muted"><BiLines en="No invoices for this customer yet." ar="لا توجد فواتير لهذا العميل بعد." /></p>
      )}
      {load.status === 'ready' && load.data.invoices.length > 0 && (
        <div className="items-scroll">
          <table>
            <tbody>
              {load.data.invoices.map((inv) => (
                <tr key={inv.id}>
                  <td><Link to={`/invoices/${inv.id}`} className="recent-number">{inv.status === 'draft' ? <Bi en="Draft" ar="مسودة" /> : inv.number}</Link></td>
                  <td className="muted"><Bi {...typeLabel(inv.docType, inv.invoiceType)} /></td>
                  <td className="muted">{inv.status === 'draft' ? '—' : riyadhDate(inv.date)}</td>
                  <td className="num strong">{inv.docType === 'credit_note' ? '−' : ''}{sar(inv.grandTotal)}</td>
                  <td><StatusBadge status={STATUS_KEY[inv.status]} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
