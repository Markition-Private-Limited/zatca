import { useText } from '../context/LanguageContext.jsx';
import { useState } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { isViewer, ROLES } from '../access.js';
import { formatDate, invoiceTotals, lineTotals, money, vatRate } from '../invoicing.js';
import InfoList, { customerRows } from '../components/InfoList.jsx';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { Ar, Bi, BiLines, STATUS_LABELS, TYPE_LABELS, Name } from '../components/Bilingual.jsx';
import { IconArrowLeft, IconBan, IconCheck, IconFileMinus, IconFilePlus, IconPrinter } from '../components/icons.jsx';

export default function InvoiceDetails() {
  const t = useText();
  const { id } = useParams();
  const { user } = useAuth();
  const { invoices, updateInvoice } = useDemoData();
  const toast = useToast();
  const [voiding, setVoiding] = useState(false);

  const inv = invoices.find((i) => String(i.id) === id);
  // a cashier can only open their own invoices, even with the address typed in
  if (!inv || (user.role === ROLES.CASHIER && inv.createdBy !== user.email)) return <Navigate to="/invoices" replace />;

  const readOnly = isViewer(user.role);
  const draft = inv.status === 'Draft';
  const note = inv.type.endsWith('Note');
  const totals = invoiceTotals(inv.lines);
  const discounted = inv.lines.some((line) => line.discount > 0);

  const issue = () => {
    updateInvoice(inv.id, { status: 'Issued' });
    toast({ en: `Invoice ${inv.number} issued`, ar: `تم إصدار الفاتورة ${inv.number}` });
  };
  const makeVoid = () => {
    updateInvoice(inv.id, { status: 'Cancelled' });
    setVoiding(false);
    toast({ en: `${inv.number} is now void`, ar: `تم إلغاء المستند ${inv.number}` });
  };
  // these buttons belong to later modules
  const notYet = (en, ar) => () => toast({ info: true, en, ar });

  return (
    <div className="content wide-content">
      <div className="dash-header items-header">
        <div className="doc-title">
          <Link to="/invoices" className="doc-back" title={t('Back to invoices', 'العودة إلى الفواتير')} aria-label="Back to invoices">
            <IconArrowLeft />
          </Link>
          <div>
            <h1 className="page-title">{draft ? <Bi {...STATUS_LABELS.Draft} /> : inv.number}</h1>
            <p className="doc-type">
              <Bi {...TYPE_LABELS[inv.type]} /> <StatusBadge status={inv.status} />
            </p>
          </div>
        </div>

        <div className="doc-actions">
          {draft && (
            <button type="button" className="primary" disabled={readOnly || !user.company.isProfileComplete} onClick={issue}>
              <IconCheck /> <Bi en="Issue invoice" ar="إصدار الفاتورة" />
            </button>
          )}
          {!draft && (
            <button type="button" onClick={notYet("Print and PDF aren't available yet", 'الطباعة وملفات PDF غير متاحة بعد')}>
              <IconPrinter /> <Bi en="Print / PDF" ar="طباعة / PDF" />
            </button>
          )}
          {!draft && !note && inv.status !== 'Cancelled' && (
            <>
              <button type="button" disabled={readOnly} onClick={notYet("Credit notes aren't available yet", 'الإشعارات الدائنة غير متاحة بعد')}>
                <IconFileMinus /> <Bi en="Credit note" ar="إشعار دائن" />
              </button>
              <button type="button" disabled={readOnly} onClick={notYet("Debit notes aren't available yet", 'الإشعارات المدينة غير متاحة بعد')}>
                <IconFilePlus /> <Bi en="Debit note" ar="إشعار مدين" />
              </button>
            </>
          )}
          {!draft && inv.status !== 'Cancelled' && (
            <button type="button" className="danger" disabled={readOnly} onClick={() => setVoiding(true)}>
              <IconBan /> <Bi en="Void" ar={note ? 'إلغاء الإشعار' : 'إلغاء الفاتورة'} />
            </button>
          )}
        </div>
      </div>

      <div className="doc-cards">
        <section className="card doc-card">
          <h2><Bi en="Customer" ar="العميل" /></h2>
          <InfoList rows={customerRows(inv.customer)} />
        </section>
        <section className="card doc-card">
          <h2><Bi en="Details" ar="التفاصيل" /></h2>
          <InfoList
            rows={[
              ['Number', 'الرقم', !draft && inv.number],
              ['Type', 'النوع', <Bi {...TYPE_LABELS[inv.type]} />],
              ['Issue date', 'تاريخ الإصدار', formatDate(inv.issueDate, !draft)],
              ['Created by', 'أنشئ بواسطة', inv.createdBy.split('@')[0]],
            ]}
          />
        </section>
        <section className="card doc-card inv-totals">
          <h2><Bi en="Totals" ar="الإجماليات" /></h2>
          <dl>
            <div><dt><Bi en="Total excl. VAT" ar="الإجمالي غير شامل الضريبة" /></dt><dd>{money(totals.net)}</dd></div>
            <div><dt><Bi en="VAT" ar="الضريبة" /></dt><dd>{money(totals.vat)}</dd></div>
            <div className="grand"><dt><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></dt><dd>{money(totals.total)}</dd></div>
          </dl>
        </section>
      </div>

      <section className="card items-card doc-lines" aria-label="Items">
        <h2><Bi en="Items" ar="الأصناف" /></h2>
        <div className="items-scroll">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th><Bi en="Item" ar="الصنف" /></th>
                <th className="num"><Bi en="Qty" ar="الكمية" /></th>
                <th className="num"><Bi en="Unit price" ar="سعر الوحدة" /></th>
                {discounted && <th className="num"><Bi en="Discount" ar="الخصم" /></th>}
                <th className="num"><Bi en="VAT" ar="الضريبة" /></th>
                <th className="num"><Bi en="Line total" ar="إجمالي السطر" /></th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((line, index) => (
                <tr key={index}>
                  <td className="muted">{index + 1}</td>
                  <td>
                    <Name className="item-name" en={line.description} ar={line.descriptionAr} />
                  </td>
                  <td className="num" data-label="Qty" data-label-ar="الكمية">{line.qty}</td>
                  <td className="num" data-label="Unit price" data-label-ar="سعر الوحدة">{money(line.unitPrice)}</td>
                  {discounted && <td className="num" data-label="Discount" data-label-ar="الخصم">{money(line.discount)}</td>}
                  <td className="num" data-label="VAT" data-label-ar="الضريبة">{vatRate(line.vatCategory) * 100}%</td>
                  <td className="num strong">{money(lineTotals(line).total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          <Bi
            en="Unit prices exclude VAT. Line totals include VAT."
            ar="أسعار الوحدات غير شاملة الضريبة، وإجماليات الأسطر شاملة الضريبة."
          />
        </p>
      </section>

      {(inv.notes || inv.terms) && (
        <section className="card doc-card doc-notes">
          <h2><Bi en="Notes and terms" ar="الملاحظات والشروط" /></h2>
          <InfoList
            rows={[
              ['Notes', 'ملاحظات', inv.notes],
              ['Terms and conditions', 'الشروط والأحكام', inv.terms],
            ].filter(([, , text]) => text)}
          />
        </section>
      )}
      <p className="prototype-note">
        <BiLines
          en="Sample data. Totals are a demo calculation, not a ZATCA-authoritative amount."
          ar="بيانات تجريبية. الإجماليات ناتجة عن حساب تجريبي، وليست مبالغ معتمدة من هيئة الزكاة والضريبة والجمارك."
        />
      </p>

      {voiding && (
        <Modal title={`Void ${inv.number}?`} titleAr={`إلغاء ${inv.number}؟`} onClose={() => setVoiding(false)}>
          <div className="void-text">
            <p>It will no longer count in your totals. You can still find it with “Show void”. This can't be undone.</p>
            <p><Ar>لن يُحتسب في الإجماليات بعد الآن، ويمكنك العثور عليه عبر «عرض الملغاة». لا يمكن التراجع عن ذلك.</Ar></p>
          </div>
          <div className="modal-actions">
            <button type="button" onClick={() => setVoiding(false)}>
              <Bi en="Keep it" ar="الاحتفاظ به" />
            </button>
            <button type="button" className="danger" onClick={makeVoid}>
              <Bi en="Void" ar="إلغاء" />
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
