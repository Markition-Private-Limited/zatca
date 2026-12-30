import { PlatformSetting } from '../models/PlatformSetting.js';
import { HttpError } from '../utils/http.js';

// One platform setting says which ZATCA environment the whole platform talks to. It is held in the database
// (like the VAT rate), never per company, and no company route changes it.
// In this version only "sandbox" is allowed: asking for another one is refused before anything is sent.
export const ZATCA_ENVIRONMENTS = Object.freeze(['sandbox', 'simulation', 'production']);
export const ALLOWED_ENVIRONMENTS = Object.freeze(['sandbox']);
const KEY = 'zatcaEnvironment';

export async function getZatcaEnvironment() {
  const filter = { key: KEY };
  let doc;
  try {
    doc = await PlatformSetting.findOneAndUpdate(filter, { $setOnInsert: { value: 'sandbox' } }, { upsert: true, new: true });
  } catch (err) {
    if (err.code !== 11000) throw err;
    doc = await PlatformSetting.findOne(filter);
  }
  return String(doc.value);
}

// the environment to use, or an error if the platform is set to one that is not allowed yet
export async function requireAllowedEnvironment() {
  const env = await getZatcaEnvironment();
  if (!ALLOWED_ENVIRONMENTS.includes(env)) {
    throw new HttpError(409, {
      code: 'ENVIRONMENT_NOT_ALLOWED',
      error: `The ZATCA environment "${env}" is not allowed in this version. Only the sandbox can be used.`,
    });
  }
  return env;
}
