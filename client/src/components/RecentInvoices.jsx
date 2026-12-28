import { Link } from 'react-router-dom';
import { Bi, BiLines } from './Bilingual.jsx';
import InvoiceTable from './InvoiceTable.jsx';
import { IconArrowRight } from './icons.jsx';

export default function RecentInvoices({ invoices, ownOnly }) {
  return (
    <section className="card recent-card">
      <div className="recent-head">
        <div>
          <h3>
            <Bi
              en={<>Recent invoices{ownOnly && <span className="recent-own"> (yours only)</span>}</>}
              ar={<>أحدث الفواتير{ownOnly && <span className="recent-own"> (فواتيرك فقط)</span>}</>}
            />
          </h3>
          <p><BiLines en="Your latest invoices and their status." ar="أحدث فواتيرك وحالتها." /></p>
        </div>
        <Link to="/invoices" className="recent-all">
          <Bi en="View all invoices" ar="عرض جميع الفواتير" /> <IconArrowRight />
        </Link>
      </div>
      <InvoiceTable
        invoices={invoices.slice(0, 5)}
        emptyText={<BiLines en="No invoices yet." ar="لا توجد فواتير بعد." />}
      />
    </section>
  );
}
