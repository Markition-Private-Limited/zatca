// Development only: gives the app a database of its own, so nobody has to start MongoDB first.
// It uses a separate database (port 27018, data in .dev-data at the project root), never the one in MONGO_URI.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import mongoose from 'mongoose';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DEFAULT_URI = 'mongodb://127.0.0.1:27018/zatca_dev';

async function reachable(uri) {
  try {
    const c = await mongoose.createConnection(uri, { serverSelectionTimeoutMS: 1500 }).asPromise();
    await c.close();
    return true;
  } catch {
    return false;
  }
}

function findMongod() {
  if (process.env.MONGOD_PATH && fs.existsSync(process.env.MONGOD_PATH)) return process.env.MONGOD_PATH;
  const exe = process.platform === 'win32' ? 'mongod.exe' : 'mongod';
  for (const dir of String(process.env.PATH || '').split(path.delimiter)) {
    if (dir && fs.existsSync(path.join(dir, exe))) return path.join(dir, exe);
  }
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\MongoDB\\Server';
    if (fs.existsSync(base)) {
      const versions = fs.readdirSync(base).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
      for (const v of versions) {
        const p = path.join(base, v, 'bin', 'mongod.exe');
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

// Makes sure the dev database answers, starting MongoDB itself when nothing is running there. Returns the address.
export async function ensureDevDatabase() {
  const uri = process.env.DEV_MONGO_URI || DEFAULT_URI;
  if (await reachable(uri)) return uri;

  const mongod = findMongod();
  if (!mongod) {
    throw new Error('No MongoDB program was found to start the development database. Install MongoDB, or set MONGOD_PATH to mongod, or start MongoDB yourself and set DEV_MONGO_URI.');
  }
  const port = new URL(uri).port || '27017';
  const dbPath = path.join(ROOT, '.dev-data', 'mongo');
  fs.mkdirSync(dbPath, { recursive: true });
  console.log(`Starting a local development database (data in ${dbPath})`);
  const child = spawn(mongod, ['--dbpath', dbPath, '--port', port, '--bind_ip', '127.0.0.1', '--quiet', '--logpath', path.join(ROOT, '.dev-data', 'mongod.log')], { stdio: 'ignore', windowsHide: true });
  const stop = () => child.kill();
  process.on('exit', stop);
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { stop(); process.exit(0); });
  child.on('exit', (code) => { if (code) console.error(`The development database stopped (code ${code}).`); });

  for (let i = 0; i < 40; i += 1) {
    if (await reachable(uri)) return uri;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error('The development database did not start in time.');
}
