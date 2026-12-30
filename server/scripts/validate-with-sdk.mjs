// Checks our signed XML with ZATCA's official SDK validator, for all 6 document types.
//   node scripts/validate-with-sdk.mjs [path to the unzipped SDK folder]
// Needs Java 11 (JAVA_HOME or on PATH) and OpenSSL. The SDK folder is copied to a temporary folder and never changed;
// the throw-away test certificate is put into that copy only (the SDK checks the issuer and serial against its own cert.pem).
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { signInvoice } from '../src/zatca/sign.js';
import { FIRST_PREVIOUS_HASH } from '../src/zatca/xml.js';
import { makeTestMaterial, sampleDoc } from '../src/zatca/testCertificate.js';
import { reasonText } from '../src/constants/noteReasons.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sdkSource = path.resolve(process.argv[2] || path.join(here, '../../zatca-einvoicing-sdk-Java-238-R3.4.9'));
if (!fs.existsSync(path.join(sdkSource, 'Apps'))) throw new Error(`SDK folder not found: ${sdkSource}`);

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zatca-sdk-'));
const sdk = path.join(work, 'sdk').replace(/\\/g, '/');
fs.cpSync(sdkSource, sdk, { recursive: true });

const cfgFile = `${sdk}/Configuration/config.json`;
const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
for (const k of Object.keys(cfg)) cfg[k] = `${sdk}/${cfg[k].split('\\').slice(3).join('/')}`;
fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 1));

const material = makeTestMaterial('TSZEINVOICESCA2-CA');
fs.writeFileSync(`${sdk}/Data/Certificates/cert.pem`, material.certificate);

const jar = fs.readdirSync(`${sdk}/Apps`).find((f) => f.endsWith('.jar'));
const version = JSON.parse(fs.readFileSync(`${sdk}/Apps/global.json`, 'utf8')).version;
const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
const env = { ...process.env, FATOORA_HOME: `${sdk}/Apps`, SDK_CONFIG: cfgFile };

let failed = 0;
for (const invoiceType of ['standard', 'simplified']) {
  for (const docType of ['invoice', 'credit_note', 'debit_note']) {
    const note = docType !== 'invoice';
    const doc = sampleDoc({
      invoiceType, docType, number: `TEST-${docType}`, uuid: crypto.randomUUID(), issuedAt: new Date(),
      reason: note ? reasonText('4') : '', originalNumber: note ? 'TEST-1' : '',
      buyer: invoiceType === 'standard'
        ? { nameEn: 'Sample buyer', nameAr: 'مشتري تجريبي', vatNumber: '399999999800003', address: { buildingNumber: '1111', streetName: 'Sample Street', district: 'Sample District', city: 'Riyadh', postalCode: '11111', additionalNumber: '1111', country: 'SA' } }
        : { nameEn: '', nameAr: '', vatNumber: '', address: {} },
    });
    const file = `${work}/${invoiceType}_${docType}.xml`;
    fs.writeFileSync(file, signInvoice(doc, { ...material, icv: 1, previousHash: FIRST_PREVIOUS_HASH }).xml);
    const r = spawnSync(java, ['-Djdk.module.illegalAccess=deny', '-Dfile.encoding=UTF-8', '-jar', `${sdk}/Apps/${jar}`, '--globalVersion', version, '-validate', '-invoice', file], { env, encoding: 'utf8', cwd: sdk });
    const out = `${r.stdout}${r.stderr}`;
    const pass = /GLOBAL VALIDATION RESULT = PASSED/.test(out);
    if (!pass) { failed += 1; console.log(out.split('\n').filter((l) => /ERROR|FAILED/.test(l)).join('\n')); }
    console.log(`${pass ? 'PASSED' : 'FAILED'}  ${invoiceType} ${docType.replace('_', ' ')}`);
  }
}
fs.rmSync(work, { recursive: true, force: true });
process.exit(failed ? 1 : 0);
