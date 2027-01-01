import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import cookieParser from 'cookie-parser';

import authRoutes from './routes/authRoutes.js';
import companyRoutes from './routes/companyRoutes.js';
import teamRoutes from './routes/teamRoutes.js';
import invoiceRoutes from './routes/invoiceRoutes.js';
import customerRoutes from './routes/customerRoutes.js';
import itemRoutes from './routes/itemRoutes.js';
import vatRoutes from './routes/vatRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import { zatcaRoutes } from './routes/zatcaRoutes.js';
import notificationRoutes from './routes/notificationRoutes.js';
import { publicPdf } from './controllers/invoiceController.js';
import { wrap } from './utils/http.js';
import { devRoutes } from './dev/devMode.js';
import { configureSubmission } from './zatca/submission.js';
import { cronRoutes } from './zatca/cronRoute.js';

export function createApp({ zatca = {} } = {}) {
  const app = express();
  // tests plug in a stand-in for ZATCA's gateway (and may turn the automatic send after issuing off)
  configureSubmission({ client: zatca.submitClient, autoKick: zatca.autoSend });

  // Behind Vercel (or any proxy) the real client address is in X-Forwarded-For; Vercel replaces that header itself, so a
  // caller can't fake it. This makes req.ip the real address, for the login lockout and the audit log.
  if (process.env.VERCEL || process.env.STAGING === 'true') app.set('trust proxy', 1);

  // The app is one site: the server also serves the screens, so the browser talks to the same address and needs no CORS.
  // CLIENT_URL is only for another address that is allowed to call the API (comma separated); normally it is left empty.
  const origins = String(process.env.CLIENT_URL || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (origins.length) app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));


  // development tools: they answer only in local development mode (see dev/devMode.js), and say "off" otherwise
  app.use('/api/dev', devRoutes());
  app.use('/api/auth', authRoutes);
  app.use('/api/company', companyRoutes);
  app.use('/api/team', teamRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/vat', vatRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/zatca', zatcaRoutes(zatca));
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/cron', cronRoutes());
  // the one route without sign-in: a share link shows its own document and nothing else
  app.get('/api/public/invoices/:token/pdf', wrap(publicPdf));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found.' }));

  // the built screens (client/dist): every other address opens the app, which shows the right screen itself
  const screens = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../client/dist');
  if (fs.existsSync(path.join(screens, 'index.html'))) {
    app.use(express.static(screens, { index: false, maxAge: '1h' }));
    app.get('*', (_req, res) => res.sendFile(path.join(screens, 'index.html')));
  }

  app.use((err, _req, res, _next) => {
    // a handler that threw HttpError, or a body that was too large / malformed, gets its own answer
    if (err?.body && err.status) return res.status(err.status).json(err.body);
    if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'That file is too large.' });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request could not be read.' });
    console.error(err);
    return res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
