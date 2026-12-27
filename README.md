# ZATCA Invoicing

One app, with a server, a database and a login: ZATCA Phase 1 tax invoices, credit and debit notes, QR codes, bilingual
Arabic/English PDFs, sharing, customers, items, VAT, reports and team roles.

- **Client**: React + Vite + React Router (built once, then served by the server).
- **Server**: Node + Express + MongoDB (Mongoose). Sign-in uses a JWT in an httpOnly cookie.

## Install

You need Node 20 or newer and a running MongoDB (the local `mongod` / Windows "MongoDB" service, or Atlas).

```powershell
npm install
copy server\.env.example server\.env
```

Then open `server\.env` and fill in the settings below.

## Start

```powershell
npm start
```

This builds the screens and starts the server. Open **http://localhost:5000** (the address follows `PORT`).
It asks you to sign in or create an account. There is nothing else to start: no second site, no second port.

After you change client code, run `npm start` again to rebuild.

## Development mode (testing without signing in)

```powershell
npm run dev
```

One command, same URL (**http://localhost:5000**). It starts the app with its own local database (data in `.dev-data`,
port 27018, separate from the database in `MONGO_URI`; it only needs the `mongod` program installed, not a running
MongoDB), opens straight on the Dashboard already signed in as the owner of a clearly marked **TEST COMPANY**
(complete seller details, three customers, four items), and adds a **DEV** bar in the top bar:

- **Owner / Accountant / Cashier / Viewer**: one click to switch role; every role's limits apply as normal.
- **Reset test data**: puts the test company back to its starting state (invoices, numbering, customers, items).
  It touches nothing outside the test company.

These tools exist only when started with `npm run dev`, only outside `NODE_ENV=production`, and only for requests from
this computer. With `npm start` (or on a deployed server) the sign-in page is back and the dev endpoints answer 403.
Nothing else is relaxed: roles, numbering, locking and every invoice rule work exactly as in normal mode.

## Settings (`server/.env`)

| Setting | Required | What it is |
|---|---|---|
| `MONGO_URI` | yes | The database, for example `mongodb://127.0.0.1:27017/zatca` |
| `JWT_SECRET` | yes | A long random string that signs logins. Keep it secret |
| `PORT` | no | Defaults to 5000 |
| `PUBLIC_BASE_URL` | yes when deployed | The address people reach the app at, for example `https://invoices.example.com`. Share links and the links in emails and WhatsApp messages are built from it. When empty, the address of the request is used |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | yes to send real email | The email service for invoice emails, password resets, invitations and lockout notices. When `SMTP_HOST` is empty, emails are only printed in the server console |
| `JWT_EXPIRES_IN`, `TRIAL_PERIOD_DAYS`, `MAX_LOGIN_ATTEMPTS`, `LOCKOUT_MINUTES` | no | Login length, trial length and lockout policy (see `.env.example` for defaults) |
| `CLIENT_URL` | no | Leave empty. Only needed if a different address must be allowed to call the API |

`.env` files are never committed.

## Tests

```powershell
npm test
```

The tests need MongoDB. Set `TEST_MONGO_URI` to a throwaway database, for example
`mongodb://127.0.0.1:27017/zatca_test`; each run uses it as scratch space.

## What it does

- Sign-up with a 10-day trial, login with lockout, password reset, company profile and logo, team invitations and four
  roles (owner, accountant, cashier, viewer) enforced on the server for every request.
- Customers, items and VAT (the standard rate is one platform setting; ZATCA exemption reasons).
- Drafts, issuing with one gap-free number sequence per company, locked issued documents, credit and debit notes against
  an issued invoice (never above its remaining balance). Issued documents are never voided or edited: they are corrected
  with notes only.
- ZATCA Phase 1 QR code and bilingual PDF on every issued document; download, print, email, share link and WhatsApp.
- Invoice list with search and filters, Excel export, dashboard, VAT summary (Excel and PDF), invoice register.
- After the trial ends, signing in, viewing and downloading still work; issuing is blocked.

ZATCA Phase 2 (connection, certificates, clearance and reporting) is not built yet; its button on the ZATCA settings
screen is marked "Coming soon".
