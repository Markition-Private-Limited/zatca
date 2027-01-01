// One real document: the invoice, credit note or debit note as the server holds it.
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useText } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useVat } from '../context/VatContext.jsx';
import { api, files } from '../api/client.js';
import { useLoad } from '../data/useLoad.js';
import { plain, previewTotals, riyadhDate, sar, shownStatus, typeLabel } from '../data/invoiceFormat.js';
import { ZatcaStatusCard, ZatcaActivity } from '../components/ZatcaPanel.jsx';
import { isViewer } from '../access.js';
import InfoList from '../components/InfoList.jsx';
import Dropdown from '../components/Dropdown.jsx';
import { NOTE_REASONS, noteReason } from '../data/noteReasons.js';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { useToast } from '../components/Toast.jsx';
import { ConfirmDelete, ErrorState, FieldError, LoadingState } from '../components/RecordStates.jsx';
import { Bi, BiLines, Message, Name, vatLabel } from '../components/Bilingual.jsx';
import { IconArrowLeft, IconCheck, IconDownload, IconFileMinus, IconFilePlus, IconPrinter } from '../components/icons.jsx';

const ADDRESS_KEYS = ['buildingNumber', 'streetName', 'district', 'city', 'postalCode'];
const addressLine = (a = {}) => {
  const parts = [[a.buildingNumber, a.streetName], [a.district], [a.city, a.postalCode]].map((p) => p.filter(Boolean).join(' ')).filter(Boolean);
  return parts.length ? [...parts, 'Saudi Arabia'].join(', ') : '';
};

export default function InvoiceDetails() {
  const { id } = useParams();
  const load = useLoad(() => api.getInvoice(id), [id]);

  if (load.status === 'loading') return <div className="content wide-content"><LoadingState noun={{ en: 'the invoice', ar: 'الفاتورة' }} /></div>;
  if (load.status === 'error') {
    const missing = load.error.status === 404 || load.error.status === 403;
    return (
      <div className="content wide-content">
        <p><Link to="/invoices"><Bi en="Back to invoices" ar="العودة إلى الفواتير" /></Link></p>
        {missing ? (
          <div className="state-card" role="alert">
            <strong><BiLines en="This document was not found." ar="لم يتم العثور على هذا المستند." /></strong>
          </div>
        ) : (
          <ErrorState noun={{ en: 'the invoice', ar: 'الفاتورة' }} error={load.error} onRetry={load.reload} />
        )}
      </div>
    );
  }
  return <Document inv={load.data.invoice} reload={load.reload} />;
}

function Document({ inv, reload }) {
  const t = useText();
  const { user } = useAuth();
  const { vat } = useVat();
  const navigate = useNavigate();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [prefill, setPrefill] = useState(null); // a rejected note's details, to start its corrected note
  const [modal, setModal] = useState(null); // 'email' | 'share' | 'credit_note' | 'debit_note' | 'delete'
  const [shareUrl, setShareUrl] = useState(inv.shareUrl || '');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  const draft = inv.status === 'draft';
  const isNote = inv.docType !== 'invoice';
  const readOnly = isViewer(user.role);
  const trialEnded = user.company.isTrialActive === false;
  const canIssue = !readOnly && !trialEnded && user.company.isProfileComplete;
  const canNote = ['owner', 'accountant'].includes(user.role) && !trialEnded;
  const b = inv.buyer || {};
  const hasBuyer = b.nameEn || b.nameAr || b.vatNumber;
  const label = typeLabel(inv.docType, inv.invoiceType);
  const rate = inv.standardRatePercent ?? vat?.standardRate ?? 15; // a draft has no rate of its own yet
  const discounted = inv.lines.some((l) => l.discount > 0);

  const act = async (fn, done) => {
    if (busy) return;
    setBusy(true);
    setProblem('');
    try {
      await fn();
      if (done) toast(done);
    } catch (err) {
      setProblem(err.message);
    } finally {
      setBusy(false);
    }
  };

  const issue = () =>
    act(async () => {
      await api.issueInvoice(inv.id);
      reload();
    }, { en: 'Invoice issued', ar: 'تم إصدار الفاتورة' });

  const share = async () => {
    setModal('share');
    if (shareUrl) return;
    try {
      const { shareUrl: url } = await api.shareInvoice(inv.id);
      setShareUrl(url);
    } catch (err) {
      setProblem(err.message);
      setModal(null);
    }
  };

  const print = () => window.open(files.invoicePdf(inv.id), '_blank', 'noopener');
  // Phase 2: the server says whether this document may go out (a standard invoice only once ZATCA cleared it; never a rejected one)
  const canGoOut = inv.share?.allowed !== false;
  const isOwner = user.role === 'owner';
  const rejected = inv.zatca?.status === 'rejected';
  const canCorrect = rejected && !readOnly && !trialEnded && user.company.isProfileComplete && (inv.docType === 'invoice' || ['owner', 'accountant'].includes(user.role));
  const correct = () => (inv.docType === 'invoice' ? navigate(`/invoices/new?correct=${inv.id}`) : navigate(`/invoices/${inv.originalInvoiceId}?correctNote=${inv.id}`));

  // arriving from a rejected note: open the note form filled in from it
  const correctNoteId = params.get('correctNote');
  useEffect(() => {
    if (!correctNoteId || draft || isNote) return;
    let live = true;
    api.getCorrection(correctNoteId).then((c) => { if (live && c.docType !== 'invoice') { setPrefill(c); setModal(c.docType); } }).catch((err) => live && setProblem(err.message));
    return () => { live = false; };
  }, [correctNoteId]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="content wide-content">
      <div className="dash-header items-header">
        <div className="doc-title">
          <Link to="/invoices" className="doc-back" title={t('Back to invoices', 'العودة إلى الفواتير')} aria-label="Back to invoices">
            <IconArrowLeft />
          </Link>
          <div>
            <h1 className="page-title">{draft ? <Bi en="Draft" ar="مسودة" /> : inv.number}</h1>
            <p className="doc-type">
              <Bi {...label} /> <StatusBadge status={shownStatus({ status: inv.status, zatcaStatus: inv.zatca?.status })} />
            </p>
          </div>
        </div>

        <div className="doc-actions">
          {draft && (
            <>
              <button type="button" disabled={readOnly || busy} onClick={() => navigate(`/invoices/${inv.id}/edit`)}>
                <Bi en="Edit draft" ar="تعديل المسودة" />
              </button>
              <button type="button" className="primary" disabled={!canIssue || busy} onClick={issue}>
                <IconCheck /> <Bi en="Issue invoice" ar="إصدار الفاتورة" />
              </button>
              <button type="button" className="danger" disabled={readOnly || busy} onClick={() => setModal('delete')}>
                <Bi en="Delete draft" ar="حذف المسودة" />
              </button>
            </>
          )}
          {!draft && (
            <>
              {canGoOut ? (
                <a className="button-link" href={files.invoicePdf(inv.id, true)} download>
                  <IconDownload /> <Bi en="Download PDF" ar="تنزيل PDF" />
                </a>
              ) : (
                <button type="button" disabled title={t('Not available yet', 'غير متاح بعد')}>
                  <IconDownload /> <Bi en="Download PDF" ar="تنزيل PDF" />
                </button>
              )}
              <button type="button" disabled={!canGoOut} onClick={print}>
                <IconPrinter /> <Bi en="Print" ar="طباعة" />
              </button>
              <button type="button" disabled={readOnly || !canGoOut} onClick={() => setModal('email')}>
                <Bi en="Email" ar="بريد إلكتروني" />
              </button>
              <button type="button" disabled={readOnly || !canGoOut} onClick={share}>
                <Bi en="Share link" ar="رابط المشاركة" />
              </button>
              {!isNote && (
                <>
                  <button type="button" disabled={!canNote} onClick={() => setModal('credit_note')}>
                    <IconFileMinus /> <Bi en="Credit note" ar="إشعار دائن" />
                  </button>
                  <button type="button" disabled={!canNote} onClick={() => setModal('debit_note')}>
                    <IconFilePlus /> <Bi en="Debit note" ar="إشعار مدين" />
                  </button>
                </>
              )}
            </>
          )}
        </div>
      </div>

      {problem && <div className="error" role="alert" style={{ margin: '0 0 16px' }}><Message text={problem} /></div>}
      {draft && trialEnded && (
        <div className="error" style={{ margin: '0 0 16px' }}>
          <BiLines en="Your trial has ended, so this draft can't be issued." ar="انتهت الفترة التجريبية، لذلك لا يمكن إصدار هذه المسودة." />
        </div>
      )}
      {!draft && <ZatcaStatusCard inv={inv} canCorrect={canCorrect} onCorrect={correct} />}
      {!draft && (
        <p className="locked-note">
          <BiLines
            en="This document is issued and locked. It can't be edited or deleted; use a credit or debit note to correct it."
            ar="هذا المستند صادر ومقفل. لا يمكن تعديله أو حذفه؛ استخدم إشعارًا دائنًا أو مدينًا لتصحيحه."
          />
        </p>
      )}

      <div className="doc-cards">
        <section className="card doc-card">
          <h2><Bi en="Customer" ar="العميل" /></h2>
          {hasBuyer ? (
            <InfoList
              rows={[
                ['Name', 'الاسم', <BiLines en={b.nameEn || b.nameAr} ar={b.nameEn ? b.nameAr : ''} />],
                ['VAT No.', 'الرقم الضريبي', b.vatNumber],
                ['Address', 'العنوان', addressLine(b.address)],
              ].filter(([en, , v]) => v || (inv.invoiceType === 'standard' && en !== 'Address') || en === 'Name')}
            />
          ) : (
            <p className="muted"><Bi en="Walk-in customer" ar="عميل عابر" /></p>
          )}
        </section>
        <section className="card doc-card">
          <h2><Bi en="Details" ar="التفاصيل" /></h2>
          <InfoList
            rows={[
              ['Number', 'الرقم', !draft && inv.number],
              ['Type', 'النوع', <Bi {...label} />],
              [draft ? 'Created' : 'Issued', draft ? 'تاريخ الإنشاء' : 'تاريخ الإصدار', riyadhDate(draft ? inv.createdAt : inv.issuedAt, true)],
              ['Created by', 'أنشأها', inv.createdByEmail && <bdi>{inv.createdByEmail}</bdi>],
              ['Reference', 'المرجع', inv.reference],
              ...(isNote
                ? [
                    ['Original invoice', 'الفاتورة الأصلية', inv.originalInvoiceId ? <Link to={`/invoices/${inv.originalInvoiceId}`}>{inv.originalNumber}</Link> : inv.originalNumber],
                    ['Reason', 'السبب', inv.reasonCode && noteReason(inv.reasonCode) ? <BiLines en={noteReason(inv.reasonCode).en} ar={noteReason(inv.reasonCode).ar} /> : inv.reason],
                    ['Details', 'التفاصيل', inv.reasonDetails],
                  ]
                : []),
            ].filter(([en, , v]) => v || en === 'Number' || en === 'Type')}
          />
        </section>
        {isNote && inv.internalNote?.text && (
          <section className="card doc-card internal-note">
            <h2><Bi en="Internal note" ar="ملاحظة داخلية" /></h2>
            <p className="internal-note-text" dir="auto">{inv.internalNote.text}</p>
            <p className="muted internal-note-by">
              <Bi en="Written by" ar="كتبها" /> <bdi>{inv.internalNote.authorEmail}</bdi> · {riyadhDate(inv.internalNote.at, true)}
            </p>
            <p className="muted internal-note-hint">
              <BiLines en="Only people in your workspace see this. It is never on the PDF, the XML, the share link, emails or anything sent to ZATCA." ar="يراها العاملون في مساحة العمل فقط. لا تظهر أبدًا في ملف PDF أو XML أو رابط المشاركة أو البريد أو أي شيء يُرسل إلى هيئة الزكاة." />
            </p>
          </section>
        )}
        <section className="card doc-card inv-totals">
          <h2><Bi en="Totals" ar="الإجماليات" /></h2>
          <dl>
            {inv.totals.totalDiscount > 0 && <div><dt><Bi en="Discount" ar="الخصم" /></dt><dd>{sar(inv.totals.totalDiscount)}</dd></div>}
            <div><dt><Bi en="Total excl. VAT" ar="الإجمالي غير شامل الضريبة" /></dt><dd>{sar(inv.totals.subtotal)}</dd></div>
            <div><dt><Bi en="VAT" ar="الضريبة" /></dt><dd>{sar(inv.totals.totalVat)}</dd></div>
            <div className="grand"><dt><Bi en="Total incl. VAT" ar="الإجمالي شامل الضريبة" /></dt><dd>{sar(inv.totals.grandTotal)}</dd></div>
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
                <th className="num"><Bi en="Taxable" ar="الخاضع" /></th>
                <th className="num"><Bi en="VAT" ar="الضريبة" /></th>
                <th className="num"><Bi en="Line total" ar="إجمالي السطر" /></th>
              </tr>
            </thead>
            <tbody>
              {inv.lines.map((line, index) => (
                <tr key={index}>
                  <td className="muted">{index + 1}</td>
                  <td>
                    <Name className="item-name" en={line.nameEn || line.nameAr} ar={line.nameAr} />
                    {line.exemptionReasonCode && <span className="sub">{line.exemptionReasonCode} · {line.exemptionReasonEn}</span>}
                  </td>
                  <td className="num" data-label="Qty" data-label-ar="الكمية">{line.quantity}</td>
                  <td className="num" data-label="Unit price" data-label-ar="سعر الوحدة">{plain(line.unitPrice)}</td>
                  {discounted && <td className="num" data-label="Discount" data-label-ar="الخصم">{plain(line.discount)}</td>}
                  <td className="num" data-label="Taxable" data-label-ar="الخاضع">{plain(line.taxableAmount)}</td>
                  <td className="num" data-label="VAT" data-label-ar="الضريبة">{plain(line.vatAmount)} <small className="muted">({line.vatRate}%)</small></td>
                  <td className="num strong">{plain(line.lineTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p><Bi en="Unit prices exclude VAT. Line totals include VAT." ar="أسعار الوحدات غير شاملة الضريبة، وإجماليات الأسطر شاملة الضريبة." /></p>
      </section>

      <div className="doc-cards doc-cards-2">
        <section className="card doc-card">
          <h2><Bi en="VAT breakdown" ar="تفاصيل الضريبة" /></h2>
          <div className="items-scroll">
            <table>
              <thead>
                <tr>
                  <th><Bi en="Category" ar="الفئة" /></th>
                  <th className="num"><Bi en="Taxable" ar="الخاضع" /></th>
                  <th className="num"><Bi en="VAT" ar="الضريبة" /></th>
                </tr>
              </thead>
              <tbody>
                {['standard', 'zero_rated', 'exempt']
                  .filter((c) => inv.totals.byCategory?.[c] && (inv.totals.byCategory[c].taxable || inv.totals.byCategory[c].vat))
                  .map((c) => (
                    <tr key={c}>
                      <td><Bi {...vatLabel(c, rate)} /></td>
                      <td className="num">{plain(inv.totals.byCategory[c].taxable)}</td>
                      <td className="num">{plain(inv.totals.byCategory[c].vat)}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </section>

        {!draft && (
          <section className="card doc-card doc-qr">
            <h2><Bi en="QR code" ar="رمز الاستجابة السريعة" /></h2>
            <img src={files.invoiceQr(inv.id)} alt={t('ZATCA QR code', 'رمز QR الخاص بهيئة الزكاة')} width="180" height="180" />
            <p className="muted"><Bi en="Scan with the ZATCA app" ar="امسح الرمز عبر تطبيق هيئة الزكاة" /></p>
          </section>
        )}
      </div>

      {inv.notes && (
        <section className="card doc-card doc-notes">
          <h2><Bi en="Notes" ar="ملاحظات" /></h2>
          <p dir="auto">{inv.notes}</p>
        </section>
      )}

      {!draft && !isNote && (
        <section className="card doc-card" style={{ marginTop: 16 }}>
          <h2><Bi en="Credit and debit notes" ar="الإشعارات الدائنة والمدينة" /></h2>
          <p className="muted">
            <Bi en={`Credited so far: ${sar(inv.creditedTotal)} · Left to credit: ${sar(inv.remainingToCredit)}`} ar={`المُشعَر به حتى الآن: ${sar(inv.creditedTotal)} · المتبقي: ${sar(inv.remainingToCredit)}`} />
          </p>
          {inv.relatedNotes.length === 0 ? (
            <p className="muted"><Bi en="No notes have been issued against this invoice." ar="لم تصدر إشعارات على هذه الفاتورة." /></p>
          ) : (
            <div className="items-scroll">
              <table>
                <tbody>
                  {inv.relatedNotes.map((n) => (
                    <tr key={n.id}>
                      <td><Link to={`/invoices/${n.id}`} className="recent-number">{n.number}</Link></td>
                      <td className="muted"><Bi {...typeLabel(n.docType, n.invoiceType)} /></td>
                      <td className="muted">{riyadhDate(n.date, true)}</td>
                      <td className="num strong">{sar(n.grandTotal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {!draft && isOwner && <ZatcaActivity inv={inv} />}

      {modal === 'delete' && (
        <ConfirmDelete
          title="Delete this draft?"
          titleAr="حذف هذه المسودة؟"
          name={`${b.nameEn || b.nameAr || ''} ${sar(inv.totals.grandTotal)}`.trim()}
          onClose={() => setModal(null)}
          onConfirm={async () => {
            await api.deleteInvoice(inv.id);
            toast({ en: 'Draft deleted', ar: 'تم حذف المسودة' });
            navigate('/invoices', { replace: true });
          }}
        />
      )}
      {modal === 'email' && <EmailModal inv={inv} onClose={() => setModal(null)} />}
      {modal === 'share' && <ShareModal inv={inv} url={shareUrl} onClose={() => setModal(null)} />}
      {(modal === 'credit_note' || modal === 'debit_note') && (
        <NoteModal
          inv={inv}
          docType={modal}
          rate={rate}
          prefill={prefill}
          onClose={() => { setModal(null); setPrefill(null); if (correctNoteId) setParams({}, { replace: true }); }}
          onDone={(note) => {
            setModal(null);
            toast({ en: `${note.number} issued`, ar: `تم إصدار ${note.number}` });
            navigate(`/invoices/${note.id}`);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------- email

function EmailModal({ inv, onClose }) {
  const toast = useToast();
  const [to, setTo] = useState(inv.buyer?.email || '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const send = async () => {
    setBusy(true);
    setError('');
    try {
      const r = await api.emailInvoice(inv.id, { to, message });
      toast({ en: `Sent to ${r.to}`, ar: `تم الإرسال إلى ${r.to}` });
      onClose();
    } catch (err) {
      setError(err.data?.fields?.to || err.message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Email to the buyer" titleAr="إرسال بالبريد إلى المشتري" onClose={busy ? () => {} : onClose}>
      <p className="muted"><BiLines en={`${inv.number} is sent as a PDF attachment.`} ar={`يُرسل ${inv.number} كملف PDF مرفق.`} /></p>
      <label className="inv-field">
        <Bi en="To" ar="إلى" />
        <input type="email" dir="ltr" autoFocus value={to} onChange={(e) => setTo(e.target.value)} placeholder="buyer@example.com" />
      </label>
      <label className="inv-field">
        <Bi en="Message (optional)" ar="رسالة (اختياري)" />
        <textarea rows={3} dir="auto" maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      {error && <div className="error" role="alert"><Message text={error} /></div>}
      <div className="modal-actions">
        <button type="button" disabled={busy} onClick={onClose}><Bi en="Cancel" ar="إلغاء" /></button>
        <button type="button" className="primary" disabled={busy || !to.trim()} onClick={send}>
          <Bi en={busy ? 'Sending…' : 'Send'} ar={busy ? 'جارٍ الإرسال…' : 'إرسال'} />
        </button>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- share link and WhatsApp

function ShareModal({ inv, url, onClose }) {
  const t = useText();
  const toast = useToast();
  const seller = inv.seller?.nameEn || inv.seller?.nameAr || '';
  const text = `${seller} – ${inv.number}\n${url}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast({ en: 'Link copied', ar: 'تم نسخ الرابط' });
    } catch {
      document.getElementById('share-link')?.select();
    }
  };

  return (
    <Modal title="Share this document" titleAr="مشاركة هذا المستند" onClose={onClose}>
      {!url ? (
        <div className="state-card" role="status"><span className="spinner" aria-hidden="true" /></div>
      ) : (
        <>
          <p className="muted">
            <BiLines en="Anyone with this link can open this one document as a PDF. It shows nothing else." ar="يمكن لأي شخص لديه هذا الرابط فتح هذا المستند وحده كملف PDF، ولا يعرض شيئًا آخر." />
          </p>
          <input id="share-link" className="share-link" readOnly dir="ltr" value={url} onFocus={(e) => e.target.select()} aria-label={t('Share link', 'رابط المشاركة')} />
          <div className="modal-actions">
            <button type="button" onClick={copy}><Bi en="Copy link" ar="نسخ الرابط" /></button>
            <a className="button-link whatsapp" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">
              <Bi en="Send on WhatsApp" ar="إرسال عبر واتساب" />
            </a>
          </div>
        </>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- credit and debit notes

const NOTE_CATEGORIES = ['standard', 'zero_rated', 'exempt'];
const blankNoteLine = () => ({ key: crypto.randomUUID(), itemId: '', custom: true, nameEn: '', nameAr: '', unit: '', quantity: '1', unitPrice: '', discount: '', vatCategory: 'standard', exemptionReasonCode: '' });

function NoteModal({ inv, docType, rate, prefill, onClose, onDone }) {
  const credit = docType === 'credit_note';
  const { vat } = useVat();
  const reasons = vat?.exemptionReasons || [];
  // A debit note adds something new: it starts with no lines, and the invoice is shown only as a reference.
  // (A corrected note, made from a rejected one, starts with that note's lines.)
  const fresh = !credit && !prefill;
  const [lines, setLines] = useState(() =>
    (fresh ? [] : prefill?.lines || inv.lines).map((l) => ({
      key: crypto.randomUUID(),
      itemId: l.itemId || '',
      nameEn: l.nameEn,
      nameAr: l.nameAr,
      unit: l.unit || '',
      quantity: String(l.quantity),
      unitPrice: String(l.unitPrice),
      discount: l.discount ? String(l.discount) : '',
      vatCategory: l.vatCategory,
      exemptionReasonCode: l.exemptionReasonCode || '',
    }))
  );
  const [reasonCode, setReasonCode] = useState(prefill?.reasonCode || '');
  const [reasonDetails, setReasonDetails] = useState(prefill?.reasonDetails || '');
  const [internalNote, setInternalNote] = useState('');
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [failureCode, setFailureCode] = useState('');
  const [busy, setBusy] = useState(false);

  const totals = previewTotals(lines, rate);
  const set = (key, changes) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...changes } : l)));

  const submit = async () => {
    setBusy(true);
    setFailure('');
    try {
      const { invoice } = await api.createNote(inv.id, {
        docType,
        reasonCode,
        reasonDetails,
        internalNote,
        ...(prefill ? { correctionOf: prefill.from.id } : {}),
        lines: lines.map(({ key, itemId, custom, ...l }) => ({ ...l, itemId: itemId || undefined, exemptionReasonCode: l.vatCategory === 'standard' ? '' : l.exemptionReasonCode })),
      });
      onDone(invoice);
    } catch (err) {
      setBusy(false);
      setErrors(err.data?.fields || {});
      setFailure(err.data?.fields ? '' : err.message);
      setFailureCode(err.data?.code || '');
    }
  };

  return (
    <Modal wide title={credit ? `Credit note for ${inv.number}` : `Debit note for ${inv.number}`} titleAr={credit ? `إشعار دائن للفاتورة ${inv.number}` : `إشعار مدين للفاتورة ${inv.number}`} onClose={busy ? () => {} : onClose}>
      <p className="muted">
        <BiLines
          en={`${credit ? 'Credits' : 'Adds to'} ${inv.number}, which is ${inv.invoiceType === 'standard' ? 'a standard' : 'a simplified'} invoice, so this note is too.${credit ? ` Left to credit: ${sar(inv.remainingToCredit)}.` : ''}`}
          ar={`${credit ? 'يخصم من' : 'يضيف إلى'} الفاتورة ${inv.number}، وهي فاتورة ${inv.invoiceType === 'standard' ? 'قياسية' : 'مبسطة'}، وكذلك هذا الإشعار.${credit ? ` المتبقي للإشعار الدائن: ${sar(inv.remainingToCredit)}.` : ''}`}
        />
      </p>
      <div className="inv-field">
        <span><Bi en="Reason (ZATCA)" ar="السبب (هيئة الزكاة)" /> <b className="required">*</b></span>
        <Dropdown
          label="Reason for this note"
          placeholder={<Bi en="Choose a reason" ar="اختر السبب" />}
          value={reasonCode}
          onChange={(v) => { setReasonCode(v); setErrors((x) => ({ ...x, reasonCode: undefined })); }}
          options={NOTE_REASONS.map((r) => ({ value: r.code, label: <BiLines en={r.en} ar={r.ar} />, short: r.code }))}
        />
        <FieldError text={errors.reasonCode} />
      </div>
      <label className="inv-field">
        <span><Bi en="Details (optional)" ar="تفاصيل (اختياري)" /></span>
        <input type="text" dir="auto" maxLength={300} value={reasonDetails} onChange={(e) => { setReasonDetails(e.target.value); setErrors((x) => ({ ...x, reasonDetails: undefined })); }} />
        <small><Bi en="Goes on the note and on its PDF, in the XML sent to ZATCA." ar="تظهر في الإشعار وفي ملف PDF الخاص به وفي ملف XML المرسل إلى الهيئة." /></small>
        <FieldError text={errors.reasonDetails} />
      </label>
      <label className="inv-field">
        <span><Bi en="Internal note (optional)" ar="ملاحظة داخلية (اختياري)" /></span>
        <textarea dir="auto" rows={2} maxLength={1000} value={internalNote} onChange={(e) => { setInternalNote(e.target.value); setErrors((x) => ({ ...x, internalNote: undefined })); }} />
        <small><Bi en="Only your workspace sees this. Never on the PDF, XML, share link or anything sent to ZATCA. It can't be changed after issuing." ar="يراها فريق مساحة العمل فقط. لا تظهر في PDF أو XML أو رابط المشاركة أو أي شيء يُرسل إلى الهيئة. لا يمكن تعديلها بعد الإصدار." /></small>
        <FieldError text={errors.internalNote} />
      </label>
      <FieldError text={errors.lines} />

      {fresh && (
        <details className="note-reference">
          <summary><Bi en={`The original invoice, ${inv.number} (for reference only)`} ar={`الفاتورة الأصلية ${inv.number} (للاطلاع فقط)`} /></summary>
          <table>
            <tbody>
              {inv.lines.map((l, i) => (
                <tr key={i}>
                  <td><Name en={l.nameEn || l.nameAr} ar={l.nameAr} /></td>
                  <td className="num">{plain(l.quantity)} × {plain(l.unitPrice)}</td>
                  <td className="num">{sar(l.lineTotal ?? l.total ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {fresh && lines.length === 0 && (
        <p className="muted"><BiLines en="Add the lines this debit note charges. The invoice’s own lines are not copied." ar="أضف البنود التي يحاسب عليها هذا الإشعار المدين. لا تُنسخ بنود الفاتورة." /></p>
      )}

      <div className="note-lines">
        {lines.map((l, i) => (
          <div className="note-line" key={l.key}>
            {l.custom ? (
              <div className="note-name note-name-edit">
                <label>
                  <span className="inv-cell-label"><Bi en="Item name (English)" ar="اسم الصنف (بالإنجليزية)" /></span>
                  <input type="text" maxLength={200} value={l.nameEn} onChange={(e) => set(l.key, { nameEn: e.target.value })} />
                  <FieldError text={errors[`lines.${i}.nameEn`]} />
                </label>
                <label>
                  <span className="inv-cell-label"><Bi en="Item name (Arabic)" ar="اسم الصنف (بالعربية)" /></span>
                  <input type="text" dir="rtl" maxLength={200} value={l.nameAr} onChange={(e) => set(l.key, { nameAr: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="note-name"><Name en={l.nameEn || l.nameAr} ar={l.nameAr} /></div>
            )}
            <label>
              <span className="inv-cell-label"><Bi en="Qty" ar="الكمية" /></span>
              <input type="number" min="0" step="any" inputMode="decimal" value={l.quantity} onChange={(e) => set(l.key, { quantity: e.target.value })} />
              <FieldError text={errors[`lines.${i}.quantity`]} />
            </label>
            <label>
              <span className="inv-cell-label"><Bi en="Unit price" ar="سعر الوحدة" /></span>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={l.unitPrice} onChange={(e) => set(l.key, { unitPrice: e.target.value })} />
              <FieldError text={errors[`lines.${i}.unitPrice`]} />
            </label>
            <label>
              <span className="inv-cell-label"><Bi en="Discount" ar="الخصم" /></span>
              <input type="number" min="0" step="0.01" inputMode="decimal" value={l.discount} onChange={(e) => set(l.key, { discount: e.target.value })} />
              <FieldError text={errors[`lines.${i}.discount`]} />
            </label>
            <button type="button" className="inv-remove" aria-label={`Remove line ${i + 1}`} disabled={!fresh && lines.length === 1} onClick={() => setLines((prev) => prev.filter((x) => x.key !== l.key))}>
              ×
            </button>
            {l.custom && (
              <div className="note-vat">
                <div className="inv-field">
                  <span className="inv-cell-label"><Bi en="VAT category" ar="فئة الضريبة" /></span>
                  <Dropdown
                    label={`VAT category, line ${i + 1}`}
                    value={l.vatCategory}
                    onChange={(v) => set(l.key, { vatCategory: v, exemptionReasonCode: '' })}
                    options={NOTE_CATEGORIES.map((c) => ({ value: c, label: <Bi {...vatLabel(c, rate)} /> }))}
                  />
                </div>
                {l.vatCategory !== 'standard' && (
                  <div className="inv-field">
                    <span className="inv-cell-label"><Bi en="Reason (ZATCA)" ar="السبب (هيئة الزكاة)" /> <b className="required">*</b></span>
                    <Dropdown
                      label={`Exemption reason, line ${i + 1}`}
                      placeholder={<Bi en="Choose a reason" ar="اختر السبب" />}
                      value={l.exemptionReasonCode}
                      onChange={(v) => set(l.key, { exemptionReasonCode: v })}
                      options={reasons.filter((r) => r.category === l.vatCategory).map((r) => ({ value: r.code, label: <BiLines en={r.en} ar={r.ar} />, short: r.code }))}
                    />
                    <FieldError text={errors[`lines.${i}.exemptionReasonCode`]} />
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      {fresh && (
        <button type="button" className="inv-add" onClick={() => setLines((prev) => [...prev, blankNoteLine()])}>
          + <Bi en="Add line" ar="إضافة سطر" />
        </button>
      )}

      <p className="note-total"><Bi en={`Note total (incl. VAT): ${sar(totals.total)}`} ar={`إجمالي الإشعار (شامل الضريبة): ${sar(totals.total)}`} /></p>
      {failure && (
        <div className="error" role="alert">
          <Message text={failure} />
          {failureCode === 'CERTIFICATE_EXPIRED' && <> <Link to="/zatca-settings?renew=1" className="button-link"><Bi en="Renew now" ar="جدّد الآن" /></Link></>}
        </div>
      )}
      <div className="modal-actions">
        <button type="button" disabled={busy} onClick={onClose}><Bi en="Cancel" ar="إلغاء" /></button>
        <button type="button" className="primary" disabled={busy || !reasonCode || lines.length === 0} onClick={submit}>
          <Bi en={busy ? 'Issuing…' : credit ? 'Issue credit note' : 'Issue debit note'} ar={busy ? 'جارٍ الإصدار…' : credit ? 'إصدار الإشعار الدائن' : 'إصدار الإشعار المدين'} />
        </button>
      </div>
    </Modal>
  );
}
