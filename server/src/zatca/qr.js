// the timestamp is the invoice's issue date and time in UTC, written yyyy-MM-ddTHH:mm:ss (as ZATCA's SDK writes it)
const isoTimestamp = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, '');

// ZATCA Phase 2 QR code: TLV (tag, length, value), then Base64. Tags 1-5 are text (UTF-8); tags 6-9 are raw bytes.
//   1 seller name   2 seller VAT number   3 timestamp (ISO 8601, UTC)   4 total with VAT   5 VAT total
//   6 hash of the XML invoice   7 ECDSA signature of that hash   8 public key
// Tags 6 and 7 are written as the Base64 text of the hash and of the signature (that is how ZATCA's SDK writes and reads
// them); tags 8 and 9 are raw bytes.
//   9 the certificate's own signature (ZATCA's stamp), for simplified invoices and their notes
// Source: Security Features Implementation Standards, section 4 (Table 3).
function tlv(tag, value) {
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(String(value), 'utf8');
  if (bytes.length > 255) throw new Error(`QR field ${tag} is longer than 255 bytes.`);
  return Buffer.concat([Buffer.from([tag, bytes.length]), bytes]);
}

export function buildPhase2Qr({ sellerName, vatNumber, issuedAt, grandTotal, totalVat, hash, signature, publicKeyDer, certificateSignature }) {
  const parts = [
    tlv(1, sellerName),
    tlv(2, vatNumber),
    tlv(3, isoTimestamp(issuedAt)),
    tlv(4, Number(grandTotal).toFixed(2)),
    tlv(5, Number(totalVat).toFixed(2)),
    tlv(6, hash),
    tlv(7, signature),
    tlv(8, publicKeyDer),
  ];
  if (certificateSignature) parts.push(tlv(9, certificateSignature));
  return Buffer.concat(parts).toString('base64');
}

// reads a code back, tag by tag: raw bytes for every tag
export function decodePhase2Qr(base64) {
  const buf = Buffer.from(base64, 'base64');
  const out = {};
  let i = 0;
  while (i < buf.length) {
    out[buf[i]] = buf.subarray(i + 2, i + 2 + buf[i + 1]);
    i += 2 + buf[i + 1];
  }
  return out;
}
