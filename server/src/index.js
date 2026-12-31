import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

// settings come from server/.env, wherever the app is started from (values already set in the environment win)
dotenv.config({ path: fileURLToPath(new URL('../.env', import.meta.url)) });

import { createApp } from './app.js';
import { ensureReady } from './bootstrap.js';
import { startScheduler } from './zatca/submission.js';

// development mode (npm run dev) may run without a .env file
if (process.env.DEV_MODE === 'true' && process.env.NODE_ENV !== 'production' && !process.env.JWT_SECRET) process.env.JWT_SECRET = 'development-only-secret';

const PORT = process.env.PORT || 5000;

ensureReady() // connects, makes sure the VAT rate and the unique indexes exist
  .then(async () => {
    const app = createApp();
    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
      startScheduler(); // documents waiting for ZATCA are sent every minute
      if (process.env.DEV_MODE === 'true' && process.env.NODE_ENV !== 'production') console.log(`DEVELOPMENT MODE: open http://localhost:${PORT} (signed in automatically as the test company's owner)`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
