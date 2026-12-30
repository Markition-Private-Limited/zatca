// For tests only: makes a throw-away key pair and a self-signed certificate (secp256k1) with the OpenSSL program.
// Nothing here is kept in the project: the files live in a temporary folder that is removed straight away.
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { KEY_CURVE } from './keys.js';

export function opensslAvailable() {
  return spawnSync('openssl', ['version']).status === 0;
}

export function makeTestMaterial(commonName = 'TEST-ISSUER') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zatca-test-'));
  try {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: KEY_CURVE });
    const privateKeyPem = privateKey.export({ type: 'pkcs8', format: 'pem' });
    const keyFile = path.join(dir, 'k.pem');
    const certFile = path.join(dir, 'c.pem');
    fs.writeFileSync(keyFile, privateKeyPem);
    const r = spawnSync('openssl', ['req', '-x509', '-new', '-key', keyFile, '-subj', `/DC=local/DC=test/CN=${commonName}`, '-days', '2', '-sha256', '-out', certFile]);
    if (r.status !== 0) throw new Error(`openssl failed: ${r.stderr}`);
    const certificate = fs.readFileSync(certFile, 'utf8').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
    return { privateKeyPem, certificate };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// a plain document like the ones the Invoice model holds
export function sampleDoc(overrides = {}) {
  const line = { nameEn: 'Coffee beans', nameAr: 'حبوب قهوة', unit: 'PCE', quantity: 2, unitPrice: 50, discount: 10, vatCategory: 'standard', vatRate: 15, grossAmount: 100, taxableAmount: 90, vatAmount: 13.5, lineTotal: 103.5, exemptionReasonCode: '', exemptionReasonEn: '', exemptionReasonAr: '' };
  return {
    number: 'INV-000001',
    uuid: '8e6000cf-1a98-4174-b3e7-b5d5954bc10d',
    issuedAt: new Date('2026-12-29T10:15:30Z'),
    docType: 'invoice',
    invoiceType: 'simplified',
    reason: '',
    originalNumber: '',
    seller: { nameEn: 'The Fooders', nameAr: 'ذا فودرز', vatNumber: '399999999900003', crNumber: '1010101010', address: { buildingNumber: '1234', streetName: 'King Fahd Road & Co', district: 'Olaya', city: 'Riyadh', postalCode: '12345', additionalNumber: '5678', country: 'SA' } },
    buyer: { nameEn: 'Food store', nameAr: 'متجر', vatNumber: '', address: {} },
    lines: [line],
    totals: { grossTotal: 100, totalDiscount: 10, subtotal: 90, totalVat: 13.5, grandTotal: 103.5 },
    ...overrides,
  };
}

// For tests only: a certificate for the public key inside a CSR, signed by a test CA (from makeTestMaterial)
export function issueFromCsr(csrPem, ca) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zatca-test-'));
  try {
    const wrap = (b64) => `-----BEGIN CERTIFICATE-----\n${b64.match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n`;
    fs.writeFileSync(path.join(dir, 'ca.pem'), wrap(ca.certificate));
    fs.writeFileSync(path.join(dir, 'ca.key'), ca.privateKeyPem);
    fs.writeFileSync(path.join(dir, 'r.csr'), csrPem);
    const r = spawnSync('openssl', ['x509', '-req', '-in', path.join(dir, 'r.csr'), '-CA', path.join(dir, 'ca.pem'), '-CAkey', path.join(dir, 'ca.key'), '-CAcreateserial', '-days', '2', '-sha256', '-out', path.join(dir, 'out.pem')]);
    if (r.status !== 0) throw new Error(`openssl failed: ${r.stderr}`);
    return fs.readFileSync(path.join(dir, 'out.pem'), 'utf8').replace(/-----[A-Z ]+-----/g, '').replace(/\s+/g, '');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
