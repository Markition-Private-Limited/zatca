// Vercel runs the whole Express app as one function (see vercel.json: every /api/... address comes here).
import { createApp } from '../server/src/app.js';
import { ensureReady } from '../server/src/bootstrap.js';

const app = createApp();

export default async function handler(req, res) {
  try {
    await ensureReady();
  } catch (err) {
    console.error('Database not ready:', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: 'The service is not ready. Try again in a moment.' }));
  }
  return app(req, res);
}
