// Just enough DER (ASN.1) to write a certificate request without OpenSSL.
const len = (n) => {
  if (n < 128) return Buffer.from([n]);
  const bytes = [];
  for (let v = n; v > 0; v = Math.floor(v / 256)) bytes.unshift(v % 256);
  return Buffer.from([0x80 | bytes.length, ...bytes]);
};
export const tlv = (tag, ...parts) => {
  const body = Buffer.concat(parts);
  return Buffer.concat([Buffer.from([tag]), len(body.length), body]);
};
export const seq = (...p) => tlv(0x30, ...p);
export const set = (...p) => tlv(0x31, ...p);
export const int0 = () => tlv(0x02, Buffer.from([0]));
export const octets = (...p) => tlv(0x04, ...p);
export const utf8 = (s) => tlv(0x0c, Buffer.from(String(s), 'utf8'));
export const printable = (s) => tlv(0x13, Buffer.from(String(s), 'ascii'));
export const bitString = (b) => tlv(0x03, Buffer.from([0]), b);
export function oid(dotted) {
  const n = dotted.split('.').map(Number);
  const out = [n[0] * 40 + n[1]];
  for (const v of n.slice(2)) {
    const chunk = [v & 0x7f];
    for (let x = v >> 7; x > 0; x >>= 7) chunk.unshift((x & 0x7f) | 0x80);
    out.push(...chunk);
  }
  return tlv(0x06, Buffer.from(out));
}
