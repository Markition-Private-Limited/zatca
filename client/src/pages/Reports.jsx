import { useText } from '../context/LanguageContext.jsx';
import { useMemo, useState } from 'react';
import { SampleDataNotice } from '../components/RecordStates.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { dayOf, salesTotals } from '../invoicing.js';
import StatusBadge from '../components/StatusBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { Ar, Bi, BiLines, PageTitle, TYPE_LABELS, Name } from '../components/Bilingual.jsx';

export default function Reports() {
  const t = useText();
  const { invoices } = useDemoData();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const toast = useToast();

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

  const onExport = () =>
    toast({ info: true, en: 'Demo only: export is not implemented yet.', ar: 'للعرض التجريبي فقط: التصدير غير متاح بعد.' });

  return (
    <div className="content wide-content reports">
      <SampleDataNotice
        en="The figures in these reports are sample data, not your company’s."
        ar="الأرقام في هذه التقارير بيانات تجريبية وليست أرقام شركتك."
      />
      <PageTitle
        eyebrow={{ en: 'Workspace', ar: 'مساحة العمل' }}
        en="Reports"
        ar="التقارير"
        sub="VAT summary and invoice register for a selected date range."
        subAr="ملخص الضريبة وسجل الفواتير للفترة المحددة."
      />

      <div className="toolbar">
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} title={t('From date', 'من تاريخ')} />
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} title={t('To date', 'إلى تاريخ')} />
        <div className="spacer" />
        <button className="secondary" onClick={onExport}>
          <Bi en="Export VAT summary" ar="تصدير ملخص الضريبة" />
        </button>
        <button className="secondary" onClick={onExport}>
          <Bi en="Export register (CSV)" ar="تصدير السجل (CSV)" />
        </button>
      </div>

      <div className="row" style={{ marginTop: 18 }}>
        <div className="card" style={{ marginTop: 0 }}>
          <h3><Bi en="Total sales" ar="إجمالي المبيعات" /></h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.sales.toFixed(2)} SAR</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <h3><Bi en="VAT (demo estimate)" ar="الضريبة (تقدير تجريبي)" /></h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.vat.toFixed(2)} SAR</div>
        </div>
        <div className="card" style={{ marginTop: 0 }}>
          <h3><Bi en="Invoice count" ar="عدد الفواتير" /></h3>
          <div style={{ fontSize: 26, fontWeight: 800, marginTop: 8 }}>{totals.count}</div>
        </div>
      </div>

      <div className="card">
        <h3><Bi en="Invoice register" ar="سجل الفواتير" /></h3>
        <table>
          <thead>
            <tr>
              <th><Bi en="Invoice #" ar="رقم الفاتورة" /></th>
              <th><Bi en="Customer" ar="العميل" /></th>
              <th><Bi en="Type" ar="النوع" /></th>
              <th><Bi en="Issue date" ar="تاريخ الإصدار" /></th>
              <th><Bi en="Status" ar="الحالة" /></th>
              <th style={{ textAlign: 'right' }}><Bi en="Amount (SAR)" ar="المبلغ (ر.س)" /></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((inv) => (
              <tr key={inv.id}>
                <td>{inv.number}</td>
                <td>
                  <Name en={inv.customer.name} ar={inv.customer.nameAr} />
                </td>
                <td><Bi en={inv.type} ar={TYPE_LABELS[inv.type].ar} /></td>
                <td>{new Date(inv.issueDate).toLocaleDateString()}</td>
                <td>
                  <StatusBadge status={inv.status} />
                </td>
                <td style={{ textAlign: 'right' }}>{inv.amount.toFixed(2)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && (
          <div className="empty-state"><BiLines en="No invoices in this range." ar="لا توجد فواتير في هذه الفترة." /></div>
        )}
      </div>

      <p className="disclaimer" style={{ marginTop: 4 }}>
        <BiLines
          en="Drafts and void documents are listed but not counted. Figures are demo estimates, not a final or ZATCA-authoritative VAT return."
          ar="المسودات والمستندات الملغاة مدرجة في السجل لكنها غير محتسبة. الأرقام تقديرات تجريبية، وليست إقرارًا ضريبيًا نهائيًا أو معتمدًا من هيئة الزكاة والضريبة والجمارك."
        />
      </p>
    </div>
  );
}
