import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ZatcaApiError } from './client.js';
import { bitString, int0, octets, oid, printable, seq, set, tlv, utf8 } from './der.js';

// Builds the certificate request (CSR) for a company's signing key, the way ZATCA's own SDK does it
// (checked by making a CSR with the SDK and reading it back with OpenSSL):
//   subject  C, OU, O, CN
//   extension 1.3.6.1.4.1.311.20.2 (certificate template name) = TSTZATCA-Code-Signing on the sandbox / non-production
//   subjectAltName directory name: SN (serial 1-...|2-...|3-...), UID (VAT number), title (invoice types, e.g. 1100),
//     registeredAddress, businessCategory
//   signed with ECDSA SHA-256 over secp256k1
// The fields and their meaning are in ZATCA's Developer Portal manual, section 5.3.1.
export const TEMPLATE_NAME = { sandbox: 'TSTZATCA-Code-Signing' };
export const SOLUTION_NAME = 'ZatcaInvoicing';
export const SOLUTION_VERSION = '1.0';
const INDUSTRY = 'Business activities';

// OpenSSL config values: drop what has a special meaning there
const clean = (v) => String(v ?? '').replace(/[\\$#;\r\n"]/g, ' ').replace(/\s+/g, ' ').trim();

export function csrFields(company, unitId = crypto.randomUUID()) {
  return {
    commonName: `TST-${clean(company.crNumber)}-${clean(company.vatNumber)}`,
    serial: `1-${SOLUTION_NAME}|2-${SOLUTION_VERSION}|3-${unitId}`,
    vat: clean(company.vatNumber),
    unit: clean(company.legalNameEn),
    org: clean(company.legalNameEn),
    country: 'SA',
    invoiceType: '1100', // standard and simplified
    location: clean([company.address?.streetName, company.address?.city].filter(Boolean).join(', ')).slice(0, 100) || 'Riyadh',
    industry: clean(company.industry) || INDUSTRY, // the company's real industry (the setup asks for it); the fallback only covers old test calls
  };
}

// The request is written in pure JavaScript (DER) so it works where there is no OpenSSL program, such as Vercel's functions.
const rdn = (type, value, asn = utf8) => set(seq(oid(type), asn(value)));
const OIDS = { C: '2.5.4.6', OU: '2.5.4.11', O: '2.5.4.10', CN: '2.5.4.3', SN: '2.5.4.4', UID: '0.9.2342.19200300.100.1.1', title: '2.5.4.12', registeredAddress: '2.5.4.26', businessCategory: '2.5.4.15' };

export function buildCsr({ company, privateKeyPem, environment = 'sandbox', unitId }) {
  const template = TEMPLATE_NAME[environment];
  if (!template) throw new ZatcaApiError('not_configured', `No certificate template is known for the "${environment}" environment.`);
  const f = csrFields(company, unitId);
  const key = crypto.createPrivateKey(privateKeyPem);
  const spki = crypto.createPublicKey(key).export({ type: 'spki', format: 'der' });
  const subject = seq(rdn(OIDS.C, f.country, printable), rdn(OIDS.OU, f.unit), rdn(OIDS.O, f.org), rdn(OIDS.CN, f.commonName));
  const alt = seq(rdn(OIDS.SN, f.serial), rdn(OIDS.UID, f.vat), rdn(OIDS.title, f.invoiceType), rdn(OIDS.registeredAddress, f.location), rdn(OIDS.businessCategory, f.industry));
  const extensions = seq(
    seq(oid('1.3.6.1.4.1.311.20.2'), octets(utf8(template))),
    seq(oid('2.5.29.17'), octets(seq(tlv(0xa4, alt))))
  );
  const attributes = tlv(0xa0, seq(oid('1.2.840.113549.1.9.14'), set(extensions)));
  const info = seq(int0(), subject, spki, attributes);
  const signature = crypto.sign('sha256', info, key); // ECDSA, SHA-256, DER
  const der = seq(info, seq(oid('1.2.840.10045.4.3.2')), bitString(signature));
  const b64 = der.toString('base64').match(/.{1,64}/g).join('\n');
  return `-----BEGIN CERTIFICATE REQUEST-----\n${b64}\n-----END CERTIFICATE REQUEST-----\n`;
}

// The same request made with OpenSSL: kept for the test that proves the two agree.
export function buildCsrWithOpenssl({ company, privateKeyPem, environment = 'sandbox', unitId }) {
  const template = TEMPLATE_NAME[environment];
  const f = csrFields(company, unitId);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zatca-csr-'));
  try {
    const keyFile = path.join(dir, 'k.pem');
    const cfgFile = path.join(dir, 'c.cnf');
    const outFile = path.join(dir, 'r.csr');
    fs.writeFileSync(keyFile, privateKeyPem, { mode: 0o600 });
    fs.writeFileSync(cfgFile, `oid_section = oids
[ oids ]
certificateTemplateName = 1.3.6.1.4.1.311.20.2
[ req ]
default_md = sha256
distinguished_name = dn
req_extensions = v3
utf8 = yes
prompt = no
string_mask = utf8only
[ dn ]
C = ${f.country}
OU = ${f.unit}
O = ${f.org}
CN = ${f.commonName}
[ v3 ]
certificateTemplateName = ASN1:UTF8String:${template}
subjectAltName = dirName:alt
[ alt ]
SN = ${f.serial}
UID = ${f.vat}
title = ${f.invoiceType}
registeredAddress = ${f.location}
businessCategory = ${f.industry}
`);
    const r = spawnSync('openssl', ['req', '-new', '-config', cfgFile, '-key', keyFile, '-out', outFile], { encoding: 'utf8' });
    if (r.status !== 0) throw new ZatcaApiError('not_configured', 'The certificate request could not be made on this server (OpenSSL is needed).');
    return fs.readFileSync(outFile, 'utf8');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}
