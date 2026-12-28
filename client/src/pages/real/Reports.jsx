// Reports for signed-in companies: the VAT summary and the invoice register for a date range, with their exports.
// Issued documents only. Credit notes are subtracted and debit notes added, by the date each was issued.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useText } from '../../context/LanguageContext.jsx';
import { api, files } from '../../api/client.js';
import { useLoad } from '../../data/useLoad.js';
import { plain, riyadhDate, riyadhToday, sar, typeLabel } from '../../data/invoiceFormat.js';
import { Bi, BiLines, Name, PageTitle } from '../../components/Bilingual.jsx';
import { ErrorState, LoadingState } from '../../components/RecordStates.jsx';
import { IconDownload } from '../../components/icons.jsx';

const monthStart = () => `${riyadhToday().slice(0, 8)}01`;
const PAGE = 50;
const CATEGORY_NAMES = {
  standard: { en: 'Standard rate', ar: 'نسبة أساسية' },
  zero_rated: { en: 'Zero-rated', ar: 'نسبة صفرية' },
  exempt: { en: 'Exempt', ar: 'معفاة' },
};

export default function Reports() {
  const t = useText();
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(riyadhToday);
  const [page, setPage] = useState(1);
  const range = { from, to };
  const rangeError = from && to && to < from;

  const vat = useLoad(() => (rangeError ? Promise.reject(Object.assign(new Error('The end date can’t be before the start date.'), { status: 400 })) : api.vatSummary(range)), [from, to]);
  const register = useLoad(() => (rangeError ? Promise.reject(new Error('The end date can’t be before the start date.')) : api.register({ ...range, page, limit: PAGE })), [from, to, page]);

  const reg = register.data;
  const pages = reg ? Math.max(1, Math.ceil(reg.total / PAGE)) : 1;

  return (
    <div className="content wide-content reports">
      <PageTitle
        eyebrow={{ en: 'Workspace', ar: 'مساحة العمل' }}
        en="Reports"
        ar="التقارير"
        sub="VAT summary and invoice register for a selected date range."
        subAr="ملخص الضريبة وسجل الفواتير للفترة المحددة."
      />

      <div className="toolbar report-toolbar">
        <label>
          <span><Bi en="From" ar="من" /></span>
          <input type="date" value={from} max={to || undefined} onChange={(e) => { setFrom(e.target.value); setPage(1); }} title={t('From date', 'من تاريخ')} />
        </label>
        <label>
          <span><Bi en="To" ar="إلى" /></span>
          <input type="date" value={to} min={from || undefined} onChange={(e) => { setTo(e.target.value); setPage(1); }} title={t('To date', 'إلى تاريخ')} />
        </label>
        <div className="spacer" />
        {!rangeError && (
          <>
            <a className="button-link secondary" href={files.vatExport({ ...range, format: 'xlsx' })} download>
              <IconDownload /> <Bi en="VAT summary (Excel)" ar="ملخص الضريبة (Excel)" />
            </a>
            <a className="button-link secondary" href={files.vatExport({ ...range, format: 'pdf' })} download>
              <IconDownload /> <Bi en="VAT summary (PDF)" ar="ملخص الضريبة (PDF)" />
            </a>
            <a className="button-link secondary" href={files.registerExport(range)} download>
              <IconDownload /> <Bi en="Register (Excel)" ar="السجل (Excel)" />
            </a>
          </>
        )}
      </div>
      {rangeError && (
        <div className="error" role="alert" style={{ marginTop: 12 }}>
          <BiLines en="The end date can’t be before the start date." ar="لا يمكن أن يكون تاريخ النهاية قبل تاريخ البداية." />
        </div>
      )}

      {!rangeError && (
        <>
          <section className="card" style={{ marginTop: 18 }}>
            <h3><Bi en="VAT summary" ar="ملخص ضريبة القيمة المضافة" /></h3>
            {vat.status === 'loading' && !vat.data && <LoadingState noun={{ en: 'the VAT summary', ar: 'ملخص الضريبة' }} />}
            {vat.status === 'error' && <ErrorState noun={{ en: 'the VAT summary', ar: 'ملخص الضريبة' }} error={vat.error} onRetry={vat.reload} />}
            {vat.data && (
              <>
                <div className="items-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th><Bi en="Category" ar="الفئة" /></th>
                        <th className="num"><Bi en="Invoices" ar="الفواتير" /></th>
                        <th className="num"><Bi en="Debit notes" ar="إشعارات مدينة" /></th>
                        <th className="num"><Bi en="Credit notes" ar="إشعارات دائنة" /></th>
                        <th className="num"><Bi en="Net taxable" ar="صافي الخاضع" /></th>
                        <th className="num"><Bi en="Net VAT" ar="صافي الضريبة" /></th>
                      </tr>
                    </thead>
                    <tbody>
                      {vat.data.rows.map((r) => (
                        <tr key={r.category}>
                          <td><Bi {...CATEGORY_NAMES[r.category]} /></td>
                          <td className="num">{plain(r.invoices.taxable)} <small className="muted">+ {plain(r.invoices.vat)}</small></td>
                          <td className="num">{plain(r.debitNotes.taxable)} <small className="muted">+ {plain(r.debitNotes.vat)}</small></td>
                          <td className="num">{plain(r.creditNotes.taxable)} <small className="muted">+ {plain(r.creditNotes.vat)}</small></td>
                          <td className="num strong">{plain(r.net.taxable)}</td>
                          <td className="num strong">{plain(r.net.vat)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="row report-totals" style={{ marginTop: 14 }}>
                  <div className="card" style={{ marginTop: 0 }}>
                    <h3><Bi en="Total excluding VAT" ar="الإجمالي غير شامل الضريبة" /></h3>
                    <div className="report-figure">{sar(vat.data.total.taxable)}</div>
                  </div>
                  <div className="card" style={{ marginTop: 0 }}>
                    <h3><Bi en="Total VAT" ar="إجمالي الضريبة" /></h3>
                    <div className="report-figure">{sar(vat.data.total.vat)}</div>
                  </div>
                  <div className="card" style={{ marginTop: 0 }}>
                    <h3><Bi en="Total including VAT" ar="الإجمالي شامل الضريبة" /></h3>
                    <div className="report-figure">{sar(vat.data.total.grand)}</div>
                  </div>
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h3><Bi en="Invoice register" ar="سجل الفواتير" /></h3>
            {register.status === 'loading' && !reg && <LoadingState noun={{ en: 'the register', ar: 'السجل' }} />}
            {register.status === 'error' && <ErrorState noun={{ en: 'the register', ar: 'السجل' }} error={register.error} onRetry={register.reload} />}
            {reg && reg.rows.length === 0 && <div className="empty-state"><BiLines en="No issued documents in this range." ar="لا توجد مستندات صادرة في هذه الفترة." /></div>}
            {reg && reg.rows.length > 0 && (
              <>
                <div className="items-scroll" style={{ opacity: register.status === 'loading' ? 0.6 : 1 }}>
                  <table>
                    <thead>
                      <tr>
                        <th><Bi en="Number" ar="الرقم" /></th>
                        <th><Bi en="Customer" ar="العميل" /></th>
                        <th><Bi en="Type" ar="النوع" /></th>
                        <th><Bi en="Issued" ar="تاريخ الإصدار" /></th>
                        <th className="num"><Bi en="Excl. VAT" ar="غير شامل" /></th>
                        <th className="num"><Bi en="VAT" ar="الضريبة" /></th>
                        <th className="num"><Bi en="Total" ar="الإجمالي" /></th>
                      </tr>
                    </thead>
                    <tbody>
                      {reg.rows.map((r) => {
                        const sign = r.docType === 'credit_note' ? -1 : 1;
                        return (
                          <tr key={r.id}>
                            <td><Link to={`/invoices/${r.id}`} className="recent-number">{r.number}</Link></td>
                            <td>{r.customerNameEn || r.customerNameAr ? <Name en={r.customerNameEn || r.customerNameAr} ar={r.customerNameAr} /> : <span className="muted"><Bi en="Walk-in customer" ar="عميل عابر" /></span>}</td>
                            <td className="muted"><Bi {...typeLabel(r.docType, r.invoiceType)} /></td>
                            <td className="muted">{riyadhDate(r.date, true)}</td>
                            <td className="num">{plain(sign * r.subtotal)}</td>
                            <td className="num">{plain(sign * r.totalVat)}</td>
                            <td className="num strong">{plain(sign * r.grandTotal)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {pages > 1 && (
                  <nav className="pager" aria-label="Pages">
                    <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}><Bi en="Previous" ar="السابق" /></button>
                    <span><Bi en={`Page ${page} of ${pages}`} ar={`صفحة ${page} من ${pages}`} /></span>
                    <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}><Bi en="Next" ar="التالي" /></button>
                  </nav>
                )}
              </>
            )}
          </section>

          {reg && (
            <div className="row">
              <section className="card" style={{ marginTop: 0 }}>
                <h3><Bi en="Sales by customer" ar="المبيعات حسب العميل" /></h3>
                {reg.salesByCustomer.length === 0 ? (
                  <div className="empty-state"><BiLines en="Nothing in this range." ar="لا شيء في هذه الفترة." /></div>
                ) : (
                  <div className="items-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th><Bi en="Customer" ar="العميل" /></th>
                          <th className="num"><Bi en="Documents" ar="المستندات" /></th>
                          <th className="num"><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></th>
                        </tr>
                      </thead>
                      <tbody>
                        {reg.salesByCustomer.map((c) => (
                          <tr key={c.key || 'walk-in'}>
                            <td>{c.nameEn || c.nameAr ? <Name en={c.nameEn || c.nameAr} ar={c.nameAr} /> : <span className="muted"><Bi en="Walk-in customers" ar="عملاء عابرون" /></span>}</td>
                            <td className="num">{c.documents}</td>
                            <td className="num strong">{plain(c.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <section className="card" style={{ marginTop: 0 }}>
                <h3><Bi en="Sales by item" ar="المبيعات حسب الصنف" /></h3>
                {reg.salesByItem.length === 0 ? (
                  <div className="empty-state"><BiLines en="Nothing in this range." ar="لا شيء في هذه الفترة." /></div>
                ) : (
                  <div className="items-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th><Bi en="Item" ar="الصنف" /></th>
                          <th className="num"><Bi en="Qty" ar="الكمية" /></th>
                          <th className="num"><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></th>
                        </tr>
                      </thead>
                      <tbody>
                        {reg.salesByItem.map((i) => (
                          <tr key={i.key}>
                            <td><Name en={i.nameEn || i.nameAr} ar={i.nameAr} /></td>
                            <td className="num">{i.quantity}</td>
                            <td className="num strong">{plain(i.total)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}
          <p className="disclaimer" style={{ marginTop: 4 }}>
            <BiLines
              en="Only issued documents are counted. Credit notes are subtracted and debit notes added, by the date each was issued."
              ar="تُحتسب المستندات الصادرة فقط. تُطرح الإشعارات الدائنة وتُضاف الإشعارات المدينة حسب تاريخ إصدار كل منها."
            />
          </p>
        </>
      )}
    </div>
  );
}
