import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ZatcaApiError } from './client.js';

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

export function buildCsr({ company, privateKeyPem, environment = 'sandbox' }) {
  const template = TEMPLATE_NAME[environment];
  if (!template) throw new ZatcaApiError('not_configured', `No certificate template is known for the "${environment}" environment.`);
  const f = csrFields(company);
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
