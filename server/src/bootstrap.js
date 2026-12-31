import { connectDB } from './config/db.js';
import { ensurePlatformDefaults } from './utils/platformSettings.js';
import { Customer } from './models/Customer.js';
import { Item } from './models/Item.js';
import { Invoice } from './models/Invoice.js';
import { ZatcaOnboarding } from './models/ZatcaOnboarding.js';
import { ZatcaExchange } from './models/ZatcaExchange.js';

// Everything that must be true before the first request: the database is connected, the standard VAT rate exists and
// the unique indexes exist (invoice numbers depend on them). Done once per running copy of the server.
let ready = null;

export function ensureReady() {
  if (!ready) {
    ready = connectDB()
      .then(async () => {
        await ensurePlatformDefaults();
        await Promise.all([Customer.init(), Item.init(), Invoice.init(), ZatcaOnboarding.init(), ZatcaExchange.init()]);
      })
      .catch((err) => {
        ready = null;
        throw err;
      });
  }
  return ready;
}
