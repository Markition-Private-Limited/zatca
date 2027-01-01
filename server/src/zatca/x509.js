import crypto from 'node:crypto';

// Reads the few things the signature and the QR code need out of a certificate: who issued it, its serial
// number, its own signature and its public key.

// minimal DER reader: [{ tag, start, end }] for the elements one level inside a constructed element
function children(buf, start, end) {
  const out = [];
  let i = start;
  while (i < end) {
    const tag = buf[i];
    let len = buf[i + 1];
    let hdr = 2;
    if (len & 0x80) {
      const n = len & 0x7f;
      len = 0;
      for (let k = 0; k < n; k += 1) len = (len << 8) | buf[i + 2 + k];
      hdr = 2 + n;
    }
    out.push({ tag, start: i + hdr, end: i + hdr + len });
    i += hdr + len;
  }
  return out;
}

export function pemFromBase64(b64) {
  const body = String(b64).replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  return `-----BEGIN CERTIFICATE-----\n${body.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
}

export function certificateInfo(certificate) {
  const x = new crypto.X509Certificate(pemFromBase64(certificate));
  const der = x.raw;
  // Certificate ::= SEQUENCE { tbsCertificate, signatureAlgorithm, signatureValue BIT STRING }
  const top = children(der, 0, der.length)[0];
  const parts = children(der, top.start, top.end);
  const sig = parts[2];
  // a BIT STRING starts with one byte giving the unused bits (0): the rest is the DER ECDSA signature
  const signatureBytes = der.subarray(sig.start + 1, sig.end);
  const cleanBase64 = String(certificate).replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  return {
    base64: cleanBase64,
    // OpenSSL lists the issuer's parts most general first; the usual written form starts with the most specific
    issuerName: x.issuer.split('\n').reverse().join(', '),
    serialDecimal: BigInt(`0x${x.serialNumber}`).toString(10),
    signatureBytes,
    publicKeyDer: x.publicKey.export({ type: 'spki', format: 'der' }),
  };
}

// when the certificate starts and ends (read from the certificate itself), and its serial number (public)
export function certificateValidity(certificate) {
  const x = new crypto.X509Certificate(pemFromBase64(certificate));
  return { validFrom: new Date(x.validFrom), validTo: new Date(x.validTo), serial: x.serialNumber };
}

// does this certificate belong to this private key? (the certificate's public key must be the key's own public key)
export function certificateMatchesKey(certificate, privateKeyPem) {
  const own = crypto.createPublicKey(crypto.createPrivateKey(privateKeyPem)).export({ type: 'spki', format: 'der' });
  return Buffer.compare(certificateInfo(certificate).publicKeyDer, own) === 0;
}
