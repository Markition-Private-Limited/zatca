import { PlatformSetting } from '../models/PlatformSetting.js';
import { DEFAULT_STANDARD_RATE_PERCENT } from '../constants/vat.js';

// The standard VAT rate, in percent. It is the one place the rate lives: items store only their
// category, and every screen and answer gets the rate from here.
export async function getVatSettings() {
  const filter = { key: 'vat' };
  const starting = { $setOnInsert: { value: { standardRate: DEFAULT_STANDARD_RATE_PERCENT } } };
  let doc;
  try {
    doc = await PlatformSetting.findOneAndUpdate(filter, starting, { upsert: true, new: true });
  } catch (err) {
    if (err.code !== 11000) throw err; // two requests created it at the same moment
    doc = await PlatformSetting.findOne(filter);
  }
  return { standardRate: Number(doc.value.standardRate) };
}

// run once when the server starts, so the setting exists before anyone asks for it
export async function ensurePlatformDefaults() {
  await getVatSettings();
}
