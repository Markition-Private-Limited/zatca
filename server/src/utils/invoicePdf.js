import { COLORS, finish, heightOf, money, newDoc, pageNumbers, riyadhStamp, rule, text } from './pdfCommon.js';
import { NOTE_REASON_BY_CODE } from '../constants/noteReasons.js';
import { qrPng } from './qr.js';

// The bilingual (Arabic + English) PDF of an issued invoice, credit note or debit note.
// Every label has its English on the left and its Arabic on the right, so the page reads correctly in both languages.

export const TITLES = {
  standard: { en: 'Tax Invoice', ar: 'فاتورة ضريبية' },
  simplified: { en: 'Simplified Tax Invoice', ar: 'فاتورة ضريبية مبسطة' },
  credit_note: { en: 'Credit Note', ar: 'إشعار دائن' },
  debit_note: { en: 'Debit Note', ar: 'إشعار مدين' },
};
export const titleFor = (docType, invoiceType) => TITLES[docType === 'invoice' ? invoiceType : docType];

const CATEGORY_LABELS = {
  standard: { en: 'Standard rate', ar: 'نسبة أساسية' },
  zero_rated: { en: 'Zero-rated', ar: 'نسبة صفرية' },
  exempt: { en: 'Exempt', ar: 'معفاة' },
};

const L = 36; // left edge
const W = 523; // content width
const R = L + W;

function addressLine(a = {}) {
  const parts = [a.buildingNumber, a.streetName, a.district, a.city, a.postalCode && `${a.postalCode}`, a.additionalNumber && `(${a.additionalNumber})`].filter(Boolean);
  return parts.join(', ');
}

// one row of a details table: English label | value | Arabic label
function detailRow(doc, y, labelEn, labelAr, value, { bold = false, align = 'left' } = {}) {
  const LABEL_W = 118;
  const VALUE_W = W - LABEL_W * 2 - 16;
  const h = Math.max(13, heightOf(doc, value, VALUE_W, { size: 9, bold }) + 3);
  text(doc, labelEn, L + 6, y + 2, LABEL_W, { size: 7.5, color: COLORS.muted });
  text(doc, value || '—', L + LABEL_W + 8, y + 1.5, VALUE_W, { size: 9, bold, align });
  text(doc, labelAr, R - LABEL_W - 6, y + 1.5, LABEL_W, { size: 8, color: COLORS.muted, align: 'right' });
  return y + h;
}

function sectionBar(doc, y, en, ar) {
  doc.save().rect(L, y, W, 17).fill(COLORS.soft).restore();
  text(doc, en, L + 6, y + 4, 240, { size: 8.5, bold: true, color: COLORS.brand });
  text(doc, ar, R - 246, y + 3, 240, { size: 9, bold: true, color: COLORS.brand, align: 'right' });
  return y + 22;
}

function partyRows(doc, y, party, { seller }) {
  let cy = y;
  if (party.nameEn) cy = detailRow(doc, cy, 'Name', 'الاسم', party.nameEn, { bold: true });
  if (party.nameAr) cy = detailRow(doc, cy, party.nameEn ? 'Name (Arabic)' : 'Name', party.nameEn ? 'الاسم (بالعربية)' : 'الاسم', party.nameAr, { bold: !party.nameEn });
  if (party.vatNumber) cy = detailRow(doc, cy, 'VAT number', 'الرقم الضريبي', party.vatNumber);
  if (seller && party.crNumber) cy = detailRow(doc, cy, 'CR number', 'السجل التجاري', party.crNumber);
  if (!seller && party.idNumber) cy = detailRow(doc, cy, `ID (${party.idType || 'other'})`, 'رقم الهوية', party.idNumber);
  const addr = addressLine(party.address);
  if (addr) cy = detailRow(doc, cy, 'Address', 'العنوان', addr);
  return cy;
}

function lineTable(doc, y, invoice) {
  const hasDiscount = invoice.lines.some((l) => Number(l.discount) > 0);
  const allCols = [
    { key: 'n', w: 20, en: '#', ar: '', align: 'center' },
    { key: 'desc', w: 158, en: 'Description', ar: 'الوصف', align: 'left' },
    { key: 'qty', w: 36, en: 'Qty', ar: 'الكمية', align: 'right' },
    { key: 'price', w: 58, en: 'Unit price', ar: 'سعر الوحدة', align: 'right' },
    { key: 'disc', w: 48, en: 'Discount', ar: 'الخصم', align: 'right' },
    { key: 'tax', w: 62, en: 'Taxable', ar: 'الخاضع', align: 'right' },
    { key: 'rate', w: 32, en: 'VAT %', ar: 'النسبة', align: 'right' },
    { key: 'vat', w: 50, en: 'VAT', ar: 'الضريبة', align: 'right' },
    { key: 'tot', w: 59, en: 'Total', ar: 'الإجمالي', align: 'right' },
  ];
  // no discount on this invoice: leave the column out and give its width to the description
  const cols = hasDiscount ? allCols : allCols.filter((c) => c.key !== 'disc').map((c) => (c.key === 'desc' ? { ...c, w: c.w + 48 } : c));
  const xs = [];
  let acc = L;
  for (const c of cols) {
    xs.push(acc);
    acc += c.w;
  }

  const header = (hy) => {
    doc.save().rect(L, hy, W, 26).fill(COLORS.brand).restore();
    cols.forEach((c, i) => {
      text(doc, c.en, xs[i] + 2, hy + 3, c.w - 4, { size: 7, bold: true, color: '#ffffff', align: c.align === 'left' ? 'left' : 'center' });
      text(doc, c.ar, xs[i] + 2, hy + 13.5, c.w - 4, { size: 7.5, bold: true, color: '#ffffff', align: c.align === 'left' ? 'right' : 'center' });
    });
    return hy + 30;
  };

  let cy = header(y);
  invoice.lines.forEach((line, idx) => {
    const reasonEn = line.exemptionReasonCode ? `${line.exemptionReasonCode} — ${line.exemptionReasonEn}` : '';
    const nameEnH = line.nameEn ? heightOf(doc, line.nameEn, cols[1].w - 4, { size: 8.5, bold: true }) : 0;
    const nameArH = line.nameAr ? heightOf(doc, line.nameAr, cols[1].w - 4, { size: 8.5 }) : 0;
    const reasonH = reasonEn ? heightOf(doc, reasonEn, cols[1].w - 4, { size: 6.5 }) + (line.exemptionReasonAr ? heightOf(doc, line.exemptionReasonAr, cols[1].w - 4, { size: 7 }) : 0) : 0;
    const rowH = Math.max(18, nameEnH + nameArH + reasonH + 6);

    if (cy + rowH > 770) {
      doc.addPage();
      cy = header(36);
    }
    if (idx % 2 === 1) doc.save().rect(L, cy - 1, W, rowH).fill('#fafafc').restore();

    let dy = cy + 2;
    text(doc, idx + 1, xs[0], cy + 3, cols[0].w, { size: 8, align: 'center' });
    if (line.nameEn) dy = text(doc, line.nameEn, xs[1] + 2, dy, cols[1].w - 4, { size: 8.5, bold: true });
    if (line.nameAr) dy = text(doc, line.nameAr, xs[1] + 2, dy, cols[1].w - 4, { size: 8.5 });
    if (reasonEn) {
      dy = text(doc, reasonEn, xs[1] + 2, dy, cols[1].w - 4, { size: 6.5, color: COLORS.muted });
      if (line.exemptionReasonAr) text(doc, line.exemptionReasonAr, xs[1] + 2, dy, cols[1].w - 4, { size: 7, color: COLORS.muted });
    }
    const cells = {
      qty: String(line.quantity),
      price: money(line.unitPrice),
      disc: money(line.discount),
      tax: money(line.taxableAmount),
      rate: `${line.vatRate}%`,
      vat: money(line.vatAmount),
      tot: money(line.lineTotal),
    };
    cols.slice(2).forEach((c, i) => {
      text(doc, cells[c.key], xs[i + 2], cy + 3, c.w - 3, { size: 8, align: 'right' });
    });
    cy += rowH;
    rule(doc, cy - 1);
  });
  return cy + 8;
}

// xml: the document's XML to attach (a Phase 2 document): the PDF is then PDF/A-3 with that XML embedded
export async function renderInvoicePdf(invoice, { logo, xml } = {}) {
  const title = titleFor(invoice.docType, invoice.invoiceType);
  const doc = newDoc({ Title: `${title.en} ${invoice.number}`, Author: invoice.seller?.nameEn || '' }, { pdfa: Boolean(xml) });
  if (xml) {
    const when = invoice.issuedAt ? new Date(invoice.issuedAt) : new Date();
    doc.file(Buffer.from(xml, 'utf8'), { name: `${invoice.number}.xml`, type: 'application/xml', description: 'ZATCA e-invoice XML', relationship: 'Alternative', creationDate: when, modifiedDate: when });
  }
  const isNote = invoice.docType !== 'invoice';

  // ---- header: logo, then the title in both languages
  let y = 36;
  if (logo?.data) {
    try {
      doc.image(logo.data, L, y, { fit: [120, 52] });
    } catch {
      // an unreadable logo never stops the invoice
    }
  }
  text(doc, title.en, L + 130, y, W - 130, { size: 17, bold: true, align: 'right', color: COLORS.brand });
  text(doc, title.ar, L + 130, y + 24, W - 130, { size: 17, bold: true, align: 'right', color: COLORS.brand });
  y += 58;
  rule(doc, y, L, R, COLORS.brand);
  y += 6;

  // ---- document details
  y = detailRow(doc, y, 'Number', 'الرقم', invoice.number, { bold: true });
  y = detailRow(doc, y, 'Issue date & time', 'تاريخ ووقت الإصدار', `${riyadhStamp(invoice.issuedAt)} (UTC+3)`);
  y = detailRow(doc, y, 'Invoice type', 'نوع الفاتورة', invoice.invoiceType === 'standard' ? 'Standard (B2B)' : 'Simplified (B2C)');
  if (isNote) {
    y = detailRow(doc, y, 'Original invoice', 'الفاتورة الأصلية', invoice.originalNumber, { bold: true });
    const r = NOTE_REASON_BY_CODE.get(invoice.reasonCode);
    if (r) {
      // one of ZATCA's reasons: shown in both languages, with the details if any
      y = detailRow(doc, y, 'Reason', 'السبب', r.en);
      y = detailRow(doc, y, '', '', r.ar, { align: 'right' });
      if (invoice.reasonDetails) y = detailRow(doc, y, 'Details', 'التفاصيل', invoice.reasonDetails);
    } else {
      y = detailRow(doc, y, 'Reason', 'السبب', invoice.reason); // a note issued before the list existed
    }
  }
  if (invoice.reference) y = detailRow(doc, y, 'Reference', 'المرجع', invoice.reference);
  y += 4;

  // ---- seller and buyer
  y = sectionBar(doc, y, 'Seller', 'البائع');
  y = partyRows(doc, y, invoice.seller, { seller: true });
  y += 4;
  const hasBuyer = invoice.buyer && (invoice.buyer.nameEn || invoice.buyer.nameAr || invoice.buyer.vatNumber);
  if (hasBuyer) {
    y = sectionBar(doc, y, 'Buyer', 'المشتري');
    y = partyRows(doc, y, invoice.buyer, { seller: false });
    y += 4;
  }

  // ---- lines
  y = lineTable(doc, y + 2, invoice);

  // the summary (totals, QR, VAT breakdown) stays together on one page
  const SUMMARY_HEIGHT = 235;
  if (y + SUMMARY_HEIGHT > 800) {
    doc.addPage();
    y = 36;
  }

  // ---- QR code (left) and totals (right)
  const top = y;
  if (invoice.qr) {
    const png = await qrPng(invoice.qr, { size: 300 });
    doc.image(png, L, top, { fit: [100, 100] });
    text(doc, 'Scan with the ZATCA app', L, top + 103, 112, { size: 6.5, color: COLORS.muted, align: 'left' });
    text(doc, 'امسح الرمز عبر تطبيق هيئة الزكاة', L, top + 112, 112, { size: 6.5, color: COLORS.muted, align: 'left' });
  }

  const TX = L + 126;
  const TW = W - 126;
  let ty = top;
  const totalRow = (en, ar, value, { bold = false } = {}) => {
    const h = bold ? 24 : 17;
    if (bold) doc.save().rect(TX, ty, TW, h).fill(COLORS.soft).restore();
    const ly = ty + (bold ? 6 : 3);
    const lyAr = ly - 2;
    text(doc, en, TX + 6, ly, 150, { size: bold ? 9.5 : 8.5, bold });
    text(doc, `${money(value)} SAR`, TX + 150, ly - (bold ? 1 : 0), 100, { size: bold ? 10.5 : 8.5, bold, align: 'right' });
    text(doc, ar, TX + TW - 156, lyAr, 150, { size: bold ? 9.5 : 8.5, bold, align: 'right', color: bold ? COLORS.ink : COLORS.muted });
    ty += h;
    if (!bold) rule(doc, ty, TX, R);
  };
  if (Number(invoice.totals.totalDiscount) > 0) {
    totalRow('Total before discount', 'الإجمالي قبل الخصم', invoice.totals.grossTotal);
    totalRow('Discount', 'الخصم', invoice.totals.totalDiscount);
  }
  totalRow('Total excluding VAT', 'الإجمالي غير شامل الضريبة', invoice.totals.subtotal);
  totalRow('Total VAT', 'إجمالي ضريبة القيمة المضافة', invoice.totals.totalVat);
  totalRow('Total including VAT', 'الإجمالي شامل الضريبة', invoice.totals.grandTotal, { bold: true });

  // ---- VAT breakdown by category
  let by = Math.max(top + 126, ty + 10);
  doc.save().rect(L, by, W, 17).fill(COLORS.soft).restore();
  text(doc, 'VAT breakdown', L + 6, by + 4, 130, { size: 8.5, bold: true, color: COLORS.brand });
  text(doc, 'تفاصيل الضريبة', R - 136, by + 3, 130, { size: 9, bold: true, color: COLORS.brand, align: 'right' });
  by += 20;
  text(doc, 'Taxable amount', L + 150, by, 110, { size: 6.5, color: COLORS.muted, align: 'right' });
  text(doc, 'VAT', L + 270, by, 80, { size: 6.5, color: COLORS.muted, align: 'right' });
  by += 10;
  for (const cat of ['standard', 'zero_rated', 'exempt']) {
    const c = invoice.totals.byCategory[cat];
    if (!c || (c.taxable === 0 && c.vat === 0)) continue;
    text(doc, CATEGORY_LABELS[cat].en + (cat === 'standard' ? ` ${c.ratePercent}%` : ''), L + 6, by, 140, { size: 8.5 });
    text(doc, money(c.taxable), L + 150, by, 110, { size: 8.5, align: 'right' });
    text(doc, money(c.vat), L + 270, by, 80, { size: 8.5, align: 'right' });
    text(doc, CATEGORY_LABELS[cat].ar, R - 156, by, 150, { size: 8.5, align: 'right', color: COLORS.muted });
    by += 16;
    rule(doc, by - 2);
  }

  if (invoice.notes) {
    by = text(doc, invoice.notes, L, by + 6, W, { size: 8, color: COLORS.muted });
  }
  text(doc, `UUID ${invoice.uuid}`, L, by + 8, W, { size: 6.5, color: COLORS.muted, align: 'left' });

  pageNumbers(doc);
  return finish(doc);
}
