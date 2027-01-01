import ExcelJS from 'exceljs';
import { zatcaStats } from '../zatca/stats.js';
import { certificateSummary } from '../zatca/expiry.js';
import { Invoice } from '../models/Invoice.js';
import { Company } from '../models/Company.js';
import { HttpError } from '../utils/http.js';
import { isYmd, riyadhDayStart, riyadhMonthStart, riyadhNextDayStart, riyadhYearMonth, scopeFor, summarize, SUMMARY_FIELDS } from '../utils/invoiceHelpers.js';
import { COLORS, finish, money, newDoc, pageNumbers, rule, text } from '../utils/pdfCommon.js';

// Credit notes take sales and VAT back; invoices and debit notes add to them.
const SIGN = { $cond: [{ $eq: ['$docType', 'credit_note'] }, -1, 1] };
const r2 = (n) => Math.round((n + (n >= 0 ? 1e-9 : -1e-9)) * 100) / 100;

const pad = (n) => String(n).padStart(2, '0');
const ymdOf = ({ year, monthIndex }, day) => `${year}-${pad(monthIndex + 1)}-${pad(day)}`;

// the date range of a report: ?from=YYYY-MM-DD&to=YYYY-MM-DD, by default this month so far
function rangeOf(req) {
  const now = riyadhYearMonth();
  const from = isYmd(req.query.from) ? req.query.from : ymdOf(now, 1);
  const today = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  const to = isYmd(req.query.to) ? req.query.to : today;
  if (to < from) throw new HttpError(400, { error: 'The end date can’t be before the start date.', fields: { to: 'The end date can’t be before the start date.' } });
  return { from, to, start: riyadhDayStart(from), end: riyadhNextDayStart(to) };
}

const issuedMatch = (req, range) => ({ ...scopeFor(req), status: 'issued', 'zatca.status': { $ne: 'rejected' }, issuedAt: { $gte: range.start, $lt: range.end } });

// ---------- dashboard (every role; a cashier sees only their own invoices)

export async function dashboard(req, res) {
  const now = riyadhYearMonth();
  let { year, monthIndex } = now;
  const m = /^(\d{4})-(\d{2})$/.exec(String(req.query.month || ''));
  if (m && Number(m[2]) >= 1 && Number(m[2]) <= 12) {
    year = Number(m[1]);
    monthIndex = Number(m[2]) - 1;
  }

  const months = [];
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, monthIndex - i, 1));
    months.push({ key: `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`, year: d.getUTCFullYear(), monthIndex: d.getUTCMonth() });
  }
  const start = riyadhMonthStart(months[0].year, months[0].monthIndex);
  const end = riyadhMonthStart(year, monthIndex + 1);

  const rows = await Invoice.aggregate([
    { $match: { ...scopeFor(req), status: 'issued', 'zatca.status': { $ne: 'rejected' }, issuedAt: { $gte: start, $lt: end } } },
    {
      $group: {
        _id: { $dateToString: { format: '%Y-%m', date: '$issuedAt', timezone: 'Asia/Riyadh' } },
        sales: { $sum: { $multiply: [SIGN, '$totals.grandTotal'] } },
        vat: { $sum: { $multiply: [SIGN, '$totals.totalVat'] } },
        invoices: { $sum: { $cond: [{ $eq: ['$docType', 'invoice'] }, 1, 0] } },
        customers: { $addToSet: { $cond: [{ $eq: ['$docType', 'credit_note'] }, null, { $toString: '$customerId' }] } },
      },
    },
  ]);
  const byMonth = new Map(rows.map((r) => [r._id, r]));
  const figure = (key) => {
    const r = byMonth.get(key);
    return {
      sales: r2(r?.sales || 0),
      vat: r2(r?.vat || 0),
      invoices: r?.invoices || 0,
      customers: (r?.customers || []).filter((c) => c && c !== 'null').length,
    };
  };
  const current = figure(months[5].key);
  const previous = figure(months[4].key);
  const change = (cur, prev) => (prev === 0 ? null : Math.round(((cur - prev) / Math.abs(prev)) * 1000) / 10);

  const recent = await Invoice.find({ ...scopeFor(req), status: 'issued' }).select(SUMMARY_FIELDS).sort({ docDate: -1, _id: -1 }).limit(6).lean();

  const co = await Company.findById(req.user.companyId).select('zatcaPhase zatcaConnectedAt');

  return res.json({
    zatca: { phase: co?.zatcaPhase || 1, connectedAt: co?.zatcaConnectedAt || null, stats: co?.zatcaPhase === 2 ? await zatcaStats(req.user.companyId) : null, certificate: co?.zatcaPhase === 2 ? await certificateSummary(req.user.companyId) : null },
    month: months[5].key,
    current,
    previous,
    changes: {
      sales: change(current.sales, previous.sales),
      vat: change(current.vat, previous.vat),
      invoices: change(current.invoices, previous.invoices),
      customers: change(current.customers, previous.customers),
    },
    // months with nothing issued are shown as zero
    series: months.map((mo) => ({ month: mo.key, sales: figure(mo.key).sales, vat: figure(mo.key).vat })),
    recent: recent.map(summarize),
  });
}

// ---------- VAT summary

const CATEGORIES = ['standard', 'zero_rated', 'exempt'];

async function vatSummaryData(req, range) {
  const rows = await Invoice.aggregate([
    { $match: issuedMatch(req, range) },
    { $unwind: '$lines' },
    { $group: { _id: { c: '$lines.vatCategory', d: '$docType' }, taxable: { $sum: '$lines.taxableAmount' }, vat: { $sum: '$lines.vatAmount' } } },
  ]);
  const empty = () => ({ taxable: 0, vat: 0 });
  const out = CATEGORIES.map((category) => ({ category, invoices: empty(), debitNotes: empty(), creditNotes: empty(), net: empty() }));
  for (const r of rows) {
    const row = out.find((o) => o.category === r._id.c);
    if (!row) continue;
    const key = { invoice: 'invoices', debit_note: 'debitNotes', credit_note: 'creditNotes' }[r._id.d];
    row[key] = { taxable: r2(r.taxable), vat: r2(r.vat) };
  }
  for (const row of out) {
    row.net = {
      taxable: r2(row.invoices.taxable + row.debitNotes.taxable - row.creditNotes.taxable),
      vat: r2(row.invoices.vat + row.debitNotes.vat - row.creditNotes.vat),
    };
  }
  const total = {
    taxable: r2(out.reduce((s, r) => s + r.net.taxable, 0)),
    vat: r2(out.reduce((s, r) => s + r.net.vat, 0)),
  };
  total.grand = r2(total.taxable + total.vat);
  return { rows: out, total };
}

export async function vatSummary(req, res) {
  const range = rangeOf(req);
  return res.json({ from: range.from, to: range.to, ...(await vatSummaryData(req, range)) });
}

const CATEGORY_NAMES = {
  standard: ['Standard rate', 'نسبة أساسية'],
  zero_rated: ['Zero-rated', 'نسبة صفرية'],
  exempt: ['Exempt', 'معفاة'],
};

async function vatSummaryPdf(req, range, data) {
  const company = await Company.findById(req.user.companyId);
  const doc = newDoc({ Title: 'VAT summary', Author: company?.legalNameEn || '' });
  let y = 36;
  text(doc, 'VAT Summary Report', 36, y, 523, { size: 16, bold: true, color: COLORS.brand, align: 'right' });
  text(doc, 'تقرير ملخص ضريبة القيمة المضافة', 36, y + 22, 523, { size: 16, bold: true, color: COLORS.brand, align: 'right' });
  y += 56;
  rule(doc, y, 36, 559, COLORS.brand);
  y += 8;
  if (company?.legalNameEn) y = text(doc, company.legalNameEn, 36, y, 523, { size: 10, bold: true }) + 2;
  if (company?.legalNameAr) y = text(doc, company.legalNameAr, 36, y, 523, { size: 10 }) + 2;
  if (company?.vatNumber) y = text(doc, `VAT number / الرقم الضريبي: ${company.vatNumber}`, 36, y, 523, { size: 8.5, color: COLORS.muted, align: 'left' }) + 2;
  y = text(doc, `Period / الفترة: ${range.from} to ${range.to}`, 36, y, 523, { size: 8.5, color: COLORS.muted, align: 'left' }) + 12;

  const cols = [
    { w: 112, en: 'Category', ar: 'الفئة' },
    { w: 82, en: 'Invoices', ar: 'الفواتير' },
    { w: 82, en: 'Debit notes', ar: 'إشعارات مدينة' },
    { w: 82, en: 'Credit notes', ar: 'إشعارات دائنة' },
    { w: 82, en: 'Net', ar: 'الصافي' },
    { w: 83, en: '', ar: '' },
  ];
  // header
  doc.save().rect(36, y, 523, 26).fill(COLORS.brand).restore();
  let x = 36;
  cols.slice(0, 5).forEach((c) => {
    text(doc, c.en, x + 3, y + 3, c.w - 6, { size: 7.5, bold: true, color: '#ffffff', align: 'center' });
    text(doc, c.ar, x + 3, y + 13.5, c.w - 6, { size: 8, bold: true, color: '#ffffff', align: 'center' });
    x += c.w;
  });
  y += 32;
  text(doc, 'Taxable amount, then VAT / المبلغ الخاضع ثم الضريبة', 36, y - 4, 523, { size: 6.5, color: COLORS.muted, align: 'left' });
  y += 8;
  for (const row of data.rows) {
    x = 36;
    text(doc, CATEGORY_NAMES[row.category][0], x + 3, y, 106, { size: 8.5, bold: true });
    text(doc, CATEGORY_NAMES[row.category][1], x + 3, y + 11, 106, { size: 8.5, align: 'left' });
    x += 112;
    for (const k of ['invoices', 'debitNotes', 'creditNotes', 'net']) {
      text(doc, money(row[k].taxable), x, y, 78, { size: 8.5, align: 'right', bold: k === 'net' });
      text(doc, money(row[k].vat), x, y + 11, 78, { size: 8, align: 'right', color: COLORS.muted });
      x += 82;
    }
    y += 28;
    rule(doc, y - 3);
  }
  y += 6;
  text(doc, 'Total taxable amount / إجمالي المبلغ الخاضع', 36, y, 400, { size: 9, bold: true, align: 'left' });
  text(doc, `${money(data.total.taxable)} SAR`, 400, y, 159, { size: 9, bold: true, align: 'right' });
  y += 16;
  text(doc, 'Total VAT / إجمالي الضريبة', 36, y, 400, { size: 9, bold: true, align: 'left' });
  text(doc, `${money(data.total.vat)} SAR`, 400, y, 159, { size: 9, bold: true, align: 'right' });
  y += 16;
  text(doc, 'Total including VAT / الإجمالي شامل الضريبة', 36, y, 400, { size: 9, bold: true, align: 'left' });
  text(doc, `${money(data.total.grand)} SAR`, 400, y, 159, { size: 9, bold: true, align: 'right' });
  y += 26;
  text(doc, 'Credit notes are subtracted and debit notes added, by the date each was issued.', 36, y, 523, { size: 7.5, color: COLORS.muted, align: 'left' });
  text(doc, 'تُطرح الإشعارات الدائنة وتُضاف الإشعارات المدينة حسب تاريخ إصدار كل منها.', 36, y + 11, 523, { size: 7.5, color: COLORS.muted });
  pageNumbers(doc);
  return finish(doc);
}

export async function exportVatSummary(req, res) {
  const range = rangeOf(req);
  const data = await vatSummaryData(req, range);
  if (req.query.format === 'pdf') {
    const pdf = await vatSummaryPdf(req, range, data);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="vat-summary-${range.from}-to-${range.to}.pdf"`);
    return res.send(pdf);
  }
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('VAT summary');
  ws.addRow([`VAT summary ${range.from} to ${range.to}`]).font = { bold: true, size: 13 };
  ws.addRow([]);
  const head = ws.addRow(['Category', 'Invoices: taxable', 'Invoices: VAT', 'Debit notes: taxable', 'Debit notes: VAT', 'Credit notes: taxable', 'Credit notes: VAT', 'Net taxable', 'Net VAT']);
  head.font = { bold: true };
  for (const r of data.rows) {
    ws.addRow([CATEGORY_NAMES[r.category][0], r.invoices.taxable, r.invoices.vat, r.debitNotes.taxable, r.debitNotes.vat, r.creditNotes.taxable, r.creditNotes.vat, r.net.taxable, r.net.vat]);
  }
  const t = ws.addRow(['Total', '', '', '', '', '', '', data.total.taxable, data.total.vat]);
  t.font = { bold: true };
  ws.addRow([]);
  ws.addRow(['Total including VAT', '', '', '', '', '', '', '', data.total.grand]).font = { bold: true };
  ws.columns.forEach((c) => (c.width = 20));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="vat-summary-${range.from}-to-${range.to}.xlsx"`);
  await wb.xlsx.write(res);
  return res.end();
}

// ---------- invoice register, sales by customer and by item

const CUSTOMER_KEY = {
  $ifNull: [
    { $toString: '$customerId' },
    { $cond: [{ $ne: ['$buyer.vatNumber', ''] }, '$buyer.vatNumber', { $cond: [{ $ne: [{ $ifNull: ['$buyer.nameEn', ''] }, ''] }, '$buyer.nameEn', ''] }] },
  ],
};

async function registerData(req, range, { page, limit }) {
  const match = issuedMatch(req, range);
  const [docs, total, byCustomer, byItem] = await Promise.all([
    Invoice.find(match).select(SUMMARY_FIELDS).sort({ sequence: 1 }).skip((page - 1) * limit).limit(limit).lean(),
    Invoice.countDocuments(match),
    Invoice.aggregate([
      { $match: match },
      {
        $group: {
          _id: CUSTOMER_KEY,
          nameEn: { $first: '$buyer.nameEn' },
          nameAr: { $first: '$buyer.nameAr' },
          documents: { $sum: 1 },
          subtotal: { $sum: { $multiply: [SIGN, '$totals.subtotal'] } },
          vat: { $sum: { $multiply: [SIGN, '$totals.totalVat'] } },
          total: { $sum: { $multiply: [SIGN, '$totals.grandTotal'] } },
        },
      },
      { $sort: { total: -1 } },
      { $limit: 500 },
    ]),
    Invoice.aggregate([
      { $match: match },
      { $unwind: '$lines' },
      {
        $group: {
          _id: { $ifNull: [{ $toString: '$lines.itemId' }, { $concat: ['typed:', { $ifNull: ['$lines.nameEn', ''] }, '|', { $ifNull: ['$lines.nameAr', ''] }] }] },
          nameEn: { $first: '$lines.nameEn' },
          nameAr: { $first: '$lines.nameAr' },
          quantity: { $sum: { $multiply: [SIGN, '$lines.quantity'] } },
          subtotal: { $sum: { $multiply: [SIGN, '$lines.taxableAmount'] } },
          vat: { $sum: { $multiply: [SIGN, '$lines.vatAmount'] } },
          total: { $sum: { $multiply: [SIGN, '$lines.lineTotal'] } },
        },
      },
      { $sort: { total: -1 } },
      { $limit: 500 },
    ]),
  ]);
  const clean = (x) => ({ ...x, key: x._id, _id: undefined, subtotal: r2(x.subtotal), vat: r2(x.vat), total: r2(x.total), quantity: x.quantity === undefined ? undefined : Math.round(x.quantity * 10000) / 10000 });
  return { rows: docs.map(summarize), total, salesByCustomer: byCustomer.map(clean), salesByItem: byItem.map(clean) };
}

export async function register(req, res) {
  const range = rangeOf(req);
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));
  return res.json({ from: range.from, to: range.to, page, limit, ...(await registerData(req, range, { page, limit })) });
}

export async function exportRegister(req, res) {
  const range = rangeOf(req);
  const data = await registerData(req, range, { page: 1, limit: 100000 });
  const wb = new ExcelJS.Workbook();
  const reg = wb.addWorksheet('Invoice register');
  reg.addRow(['Number', 'Document', 'Type', 'Date', 'Customer', 'VAT number', 'Subtotal (excl. VAT)', 'VAT', 'Total (incl. VAT)', 'Original invoice', 'Status']).font = { bold: true };
  const DOC = { invoice: 'Invoice', credit_note: 'Credit note', debit_note: 'Debit note' };
  for (const r of data.rows) {
    const sign = r.docType === 'credit_note' ? -1 : 1;
    reg.addRow([r.number, DOC[r.docType], r.invoiceType === 'standard' ? 'Standard' : 'Simplified', new Date(r.date).toISOString().slice(0, 19).replace('T', ' '), r.customerNameEn || r.customerNameAr, r.customerVatNumber, sign * r.subtotal, sign * r.totalVat, sign * r.grandTotal, r.originalNumber, 'Issued']);
  }
  reg.addRow([]);
  reg.addRow(['Credit notes are shown as negative amounts.']);
  const cust = wb.addWorksheet('Sales by customer');
  cust.addRow(['Customer', 'Customer (Arabic)', 'Documents', 'Subtotal (excl. VAT)', 'VAT', 'Total (incl. VAT)']).font = { bold: true };
  for (const c of data.salesByCustomer) cust.addRow([c.nameEn || c.key || 'Walk-in customers', c.nameAr || '', c.documents, c.subtotal, c.vat, c.total]);
  const items = wb.addWorksheet('Sales by item');
  items.addRow(['Item', 'Item (Arabic)', 'Quantity', 'Subtotal (excl. VAT)', 'VAT', 'Total (incl. VAT)']).font = { bold: true };
  for (const i of data.salesByItem) items.addRow([i.nameEn, i.nameAr, i.quantity, i.subtotal, i.vat, i.total]);
  for (const ws of wb.worksheets) ws.columns.forEach((c) => (c.width = 22));
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename="invoice-register-${range.from}-to-${range.to}.xlsx"`);
  await wb.xlsx.write(res);
  return res.end();
}
