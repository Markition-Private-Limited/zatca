import PDFDocument from 'pdfkit';
import { drawText, hasArabic as hasAr, heightOfText } from './pdfText.js';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FONT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'assets', 'fonts');

export const COLORS = { ink: '#1f2430', muted: '#6b7280', line: '#d9dce3', soft: '#f3f4f8', brand: '#5b3fd1' };

// pdfa: true makes a PDF/A-3b file (fonts embedded, archival colour and metadata), which may carry an attached file
export function newDoc(info = {}, { pdfa = false } = {}) {
  const doc = new PDFDocument({ size: 'A4', margin: 36, bufferPages: true, info, ...(pdfa ? { subset: 'PDF/A-3b', pdfVersion: '1.7', tagged: true, displayTitle: true, lang: 'en' } : {}) });
  doc.registerFont('en', path.join(FONT_DIR, 'NotoSans-Regular.ttf'));
  doc.registerFont('en-b', path.join(FONT_DIR, 'NotoSans-Bold.ttf'));
  doc.registerFont('ar', path.join(FONT_DIR, 'NotoSansArabic-Regular.ttf'));
  doc.registerFont('ar-b', path.join(FONT_DIR, 'NotoSansArabic-Bold.ttf'));
  return doc;
}

export const hasArabic = hasAr;

// Draws text in the box [x, x + width] (see pdfText.js for how Arabic and English are laid out).
// Arabic reads right to left and sits on the right edge of its box, everything else on the left, unless told otherwise.
export function text(doc, value, x, y, width, { size = 9, bold = false, color = COLORS.ink, align } = {}) {
  return drawText(doc, value, x, y, width, { size, bold, color, align });
}

export const heightOf = (doc, value, width, { size = 9, bold = false } = {}) => heightOfText(doc, value, width, { size, bold });

export const money = (n) => Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// "2026-12-28 15:30:00" in Riyadh time
export function riyadhStamp(date, withSeconds = true) {
  const t = new Date(new Date(date).getTime() + 3 * 3600 * 1000).toISOString();
  return t.slice(0, withSeconds ? 19 : 16).replace('T', ' ');
}

export const rule = (doc, y, x1 = 36, x2 = 559, color = COLORS.line) =>
  doc.save().moveTo(x1, y).lineTo(x2, y).lineWidth(0.6).strokeColor(color).stroke().restore();

export function finish(doc) {
  const chunks = [];
  return new Promise((resolve, reject) => {
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    doc.end();
  });
}

export function pageNumbers(doc, { left = 'Page', leftAr = 'صفحة' } = {}) {
  const range = doc.bufferedPageRange();
  for (let i = 0; i < range.count; i += 1) {
    doc.switchToPage(range.start + i);
    drawText(doc, `${left} ${i + 1} / ${range.count}`, 36, 812, 260, { size: 7.5, color: COLORS.muted, align: 'left' });
    drawText(doc, `${leftAr} ${i + 1} / ${range.count}`, 299, 812, 260, { size: 7.5, color: COLORS.muted, align: 'right' });
  }
}
