import QRCode from 'qrcode';

// ZATCA Phase 1 QR code: a TLV (tag, length, value) byte string, then Base64.
//   1 seller name   2 seller VAT number   3 invoice timestamp   4 total including VAT   5 VAT total
// Source: ZATCA "Security Features, Implementation Standards" / the Phase 1 QR specification.
// Every value is UTF-8; the timestamp is ISO 8601 in UTC ("2026-12-28T09:30:00Z"); amounts have 2 decimals.
const MAX_FIELD_BYTES = 255;

function tlv(tag, value) {
  const bytes = Buffer.from(String(value), 'utf8');
  if (bytes.length > MAX_FIELD_BYTES) {
    throw new Error(`QR field ${tag} is longer than ${MAX_FIELD_BYTES} bytes.`);
  }
  return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
}

export function isoTimestamp(date) {
  // no milliseconds, always UTC with a trailing Z
  return new Date(date).toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function buildPhase1Qr({ sellerName, vatNumber, issuedAt, grandTotal, totalVat }) {
  return Buffer.concat([
    tlv(1, sellerName),
    tlv(2, vatNumber),
    tlv(3, isoTimestamp(issuedAt)),
    tlv(4, Number(grandTotal).toFixed(2)),
    tlv(5, Number(totalVat).toFixed(2)),
  ]).toString('base64');
}

// Reads a code back. Used by the tests as an independent check of what was encoded.
export function decodePhase1Qr(base64) {
  const buf = Buffer.from(base64, 'base64');
  const out = {};
  let i = 0;
  while (i < buf.length) {
    const tag = buf[i];
    const len = buf[i + 1];
    out[tag] = buf.subarray(i + 2, i + 2 + len).toString('utf8');
    i += 2 + len;
  }
  return out;
}

// the picture of the code, as a PNG
export function qrPng(base64, { size = 300 } = {}) {
  return QRCode.toBuffer(base64, { type: 'png', errorCorrectionLevel: 'M', margin: 1, width: size });
}
