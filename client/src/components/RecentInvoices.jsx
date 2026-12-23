import { Link } from 'react-router-dom';
import InvoiceTable from './InvoiceTable.jsx';
import { IconArrowRight } from './icons.jsx';

export default function RecentInvoices({ invoices, ownOnly }) {
  return (
    <section className="card recent-card">
      <div className="recent-head">
        <div>
          <h3>Recent invoices{ownOnly && <span className="recent-own"> (yours only)</span>}</h3>
          <p>Your latest invoices and their status.</p>
        </div>
        <Link to="/invoices" className="recent-all">
          View all invoices <IconArrowRight />
        </Link>
      </div>
      <InvoiceTable invoices={invoices.slice(0, 5)} emptyText="No invoices yet." />
    </section>
  );
}
