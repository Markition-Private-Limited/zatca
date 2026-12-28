import { Bi, BiLines, ID_TYPES } from './Bilingual.jsx';
import { addressOf } from '../invoicing.js';

// Details with the label above the value. Each row is [English label, Arabic label, value].
export default function InfoList({ rows }) {
  return (
    <dl className="info-list">
      {rows.map(([en, ar, value]) => (
        <div key={en}>
          <dt><Bi en={en} ar={ar} /></dt>
          <dd dir="auto">{value || '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

// A business needs all of these on its invoices, so a missing one shows as a dash.
// An individual only shows the ones they have.
// (Reads a customer as an invoice keeps it, with `name`, or as it is saved, with `nameEn`.)
export function customerRows(customer) {
  const id = customer.idType === 'CRN' || !customer.idType ? { en: 'CR No.', ar: 'رقم السجل التجاري' } : ID_TYPES.find((t) => t.value === customer.idType);
  const business = customer.type === 'B2B' || customer.type === 'business';
  const name = customer.name ?? (customer.nameEn || customer.nameAr);
  return [
    ['Name', 'الاسم', <BiLines en={name} ar={customer.nameEn || customer.name ? customer.nameAr : ''} />],
    ['VAT No.', 'الرقم الضريبي', customer.vatNumber],
    [id.en, id.ar, customer.idNumber],
    ['Address', 'العنوان', addressOf(customer)],
  ].filter(([, , value]) => value || business);
}
