import express from 'express';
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
import { publicPdf } from './controllers/invoiceController.js';
import { wrap } from './utils/http.js';

export function createApp() {
  const app = express();

  // CLIENT_URL may list several origins, separated by commas. In local development the real client runs on 5174
  // next to the demo on 5173, so both are accepted when CLIENT_URL points at localhost:5173.
  const origins = String(process.env.CLIENT_URL || '').split(',').map((o) => o.trim()).filter(Boolean);
  if (origins.includes('http://localhost:5173')) origins.push('http://localhost:5174');
  app.use(cors({ origin: origins, credentials: true }));
  app.use(express.json());
  app.use(cookieParser());

  app.get('/api/health', (_req, res) => res.json({ ok: true }));

  app.use('/api/auth', authRoutes);
  app.use('/api/company', companyRoutes);
  app.use('/api/team', teamRoutes);
  app.use('/api/invoices', invoiceRoutes);
  app.use('/api/customers', customerRoutes);
  app.use('/api/items', itemRoutes);
  app.use('/api/vat', vatRoutes);
  app.use('/api/reports', reportRoutes);
  // the one route without sign-in: a share link shows its own document and nothing else
  app.get('/api/public/invoices/:token/pdf', wrap(publicPdf));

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
