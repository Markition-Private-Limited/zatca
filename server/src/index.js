import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// settings come from server/.env, wherever the app is started from (values already set in the environment win)
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

import { createApp } from './app.js';
import { connectDB } from './config/db.js';
import { ensurePlatformDefaults } from './utils/platformSettings.js';
import { Customer } from './models/Customer.js';
import { Item } from './models/Item.js';
import { Invoice } from './models/Invoice.js';

const PORT = process.env.PORT || 5000;

connectDB()
  .then(async () => {
    await ensurePlatformDefaults(); // the standard VAT rate must exist before anyone asks for it
    await Promise.all([Customer.init(), Item.init(), Invoice.init()]); // make sure the unique indexes exist (invoice numbers depend on one)
    const app = createApp();
    app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
