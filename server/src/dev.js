// `npm run dev`: the one command for local development. Starts the app in development mode: its own local database,
// already signed in as the test company's owner, with the role switcher and the reset button.
// Never use this in production: those tools only answer when DEV_MODE is on and NODE_ENV is not "production".
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

if (process.env.NODE_ENV === 'production') {
  console.error('Development mode will not start with NODE_ENV=production.');
  process.exit(1);
}
process.env.NODE_ENV = 'development';
process.env.DEV_MODE = 'true';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
console.log('Building the screens...');
execSync('npm run build --prefix client', { cwd: root, stdio: 'inherit' });

const { ensureDevDatabase } = await import('./dev/devDatabase.js');
process.env.MONGO_URI = await ensureDevDatabase();
await import('./index.js');
