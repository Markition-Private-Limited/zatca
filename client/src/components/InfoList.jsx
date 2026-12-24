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
export function customerRows(customer) {
  const id = customer.idType === 'CRN' || !customer.idType ? { en: 'CR No.', ar: 'رقم السجل التجاري' } : ID_TYPES.find((t) => t.value === customer.idType);
  return [
    ['Name', 'الاسم', <BiLines en={customer.name} ar={customer.nameAr} />],
    ['VAT No.', 'الرقم الضريبي', customer.vatNumber],
    [id.en, id.ar, customer.idNumber],
    ['Address', 'العنوان', addressOf(customer)],
  ].filter(([, , value]) => value || customer.type === 'B2B');
}
