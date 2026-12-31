// Shared helper: runs ZATCA's SDK validator on XML text. The SDK folder is copied to a temp folder and never changed;
// the throw-away test certificate is put into that copy only. Needs Java 11 (JAVA_HOME) and OpenSSL.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { makeTestMaterial } from '../src/zatca/testCertificate.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export function createSdk(sdkSource = path.resolve(here, '../../zatca-einvoicing-sdk-Java-238-R3.4.9'), { certificate } = {}) {
  if (!fs.existsSync(path.join(sdkSource, 'Apps'))) throw new Error(`SDK folder not found: ${sdkSource}`);
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'zatca-sdk-'));
  const sdk = path.join(work, 'sdk').replace(/\\/g, '/');
  fs.cpSync(sdkSource, sdk, { recursive: true });
  const cfgFile = `${sdk}/Configuration/config.json`;
  const cfg = JSON.parse(fs.readFileSync(cfgFile, 'utf8'));
  for (const k of Object.keys(cfg)) cfg[k] = `${sdk}/${cfg[k].split('\\').slice(3).join('/')}`;
  fs.writeFileSync(cfgFile, JSON.stringify(cfg, null, 1));
  const material = makeTestMaterial('TSZEINVOICESCA2-CA');
  fs.writeFileSync(`${sdk}/Data/Certificates/cert.pem`, certificate || material.certificate); // a real (sandbox) certificate can be given
  const jar = fs.readdirSync(`${sdk}/Apps`).find((f) => f.endsWith('.jar'));
  const version = JSON.parse(fs.readFileSync(`${sdk}/Apps/global.json`, 'utf8')).version;
  const java = process.env.JAVA_HOME ? path.join(process.env.JAVA_HOME, 'bin', 'java') : 'java';
  const env = { ...process.env, FATOORA_HOME: `${sdk}/Apps`, SDK_CONFIG: cfgFile };
  let n = 0;
  return {
    material,
    // returns { pass, problems: [lines with ERROR/WARN codes], out }
    // pih: the previous-invoice hash the SDK should expect (it keeps one hash in pih.txt); leave out to keep the current one
    validate(xml, { pih } = {}) {
      if (pih) fs.writeFileSync(`${sdk}/Data/PIH/pih.txt`, pih);
      const file = `${work}/doc${(n += 1)}.xml`;
      fs.writeFileSync(file, xml);
      const r = spawnSync(java, ['-Djdk.module.illegalAccess=deny', '-Dfile.encoding=UTF-8', '-jar', `${sdk}/Apps/${jar}`, '--globalVersion', version, '-validate', '-invoice', file], { env, encoding: 'utf8', cwd: sdk });
      const out = `${r.stdout}${r.stderr}`;
      const problems = out.split('\n').filter((l) => /CODE :/.test(l)).map((l) => l.replace(/^.*?(ERROR|WARN)\s+\S+\s+-\s*/, '$1 ').trim());
      return { pass: /GLOBAL VALIDATION RESULT = PASSED/.test(out), problems, out };
    },
    close() { fs.rmSync(work, { recursive: true, force: true }); },
  };
}
