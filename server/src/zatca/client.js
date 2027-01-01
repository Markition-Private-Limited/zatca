// The line to ZATCA's sandbox ("Integration Sandbox", the Developer Portal), exactly as the three API descriptions
// (Swagger "Compliance CSID", "Compliance Invoice" and "Production CSID (onboarding)") show it:
//
//   POST {base}/compliance            headers: OTP, Accept-Version: V2         body {csr}                 -> {requestID, dispositionMessage, binarySecurityToken, secret}
//   POST {base}/compliance/invoices   headers: Authorization (Basic), Accept-Version: V2, Accept-Language
//                                     body {invoiceHash, uuid, invoice}        -> {validationResults:{status, errorMessages, ...}, reportingStatus, ...}
//   POST {base}/production/csids      headers: Authorization (Basic), Accept-Version: V2
//                                     body {compliance_request_id}             -> {requestID, dispositionMessage, binarySecurityToken, secret}
//
//   {base} = https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal
//   Basic authorization: username = binarySecurityToken (the certificate), password = secret.
//   The CSR goes up as the Base64 of its PEM text. binarySecurityToken is the Base64 of the certificate's own Base64 text.
//
// Only the sandbox address is known. There is no production or simulation address in this program.
export class ZatcaApiError extends Error {
  // code: not_configured | wrong_otp | expired_otp | rejected | unavailable
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export const SANDBOX_BASE_URL = 'https://gw-fatoora.zatca.gov.sa/e-invoicing/developer-portal';
const TIMEOUT_MS = 30000;

const b64 = (text) => Buffer.from(text, 'utf8').toString('base64');
const fromB64 = (text) => Buffer.from(text, 'base64').toString('utf8');
const basic = (certificate, secret) => `Basic ${b64(`${b64(certificate)}:${secret}`)}`;

// the sandbox answers with {errors:[{code,message}]} (certificate calls) or {validationResults:{errorMessages}} (invoices)
function reasons(body) {
  if (!body || typeof body !== 'object') return [];
  const out = [];
  for (const e of body.errors || []) out.push([e.code, e.message].filter(Boolean).join(': '));
  for (const e of body.validationResults?.errorMessages || []) out.push([e.code, e.message].filter(Boolean).join(': '));
  if (body.message) out.push([body.code, body.message].filter(Boolean).join(': '));
  return out;
}

export function createZatcaClient({ baseUrl = process.env.ZATCA_SANDBOX_URL || SANDBOX_BASE_URL, fetchImpl = fetch } = {}) {
  async function send(method, path, { headers = {}, body }) {
    let res;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json', 'Accept-Version': 'V2', 'Accept-Language': 'en', ...headers },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ZatcaApiError('unavailable', 'ZATCA could not be reached.');
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch { /* not JSON */ }
    if (res.status >= 500) throw new ZatcaApiError('unavailable', 'ZATCA could not process the request just now.');
    return { status: res.status, ok: res.ok, json, text };
  }
  const post = (path, o) => send('POST', path, o);

  function certificateAnswer(r) {
    if (!r.ok || !r.json?.binarySecurityToken || !r.json?.secret) {
      throw new ZatcaApiError('rejected', reasons(r.json).join(' ') || `ZATCA answered ${r.status}.`);
    }
    return { certificate: fromB64(r.json.binarySecurityToken), secret: String(r.json.secret), requestId: String(r.json.requestID) };
  }

  return {
    isConfigured: () => true,

    async requestComplianceCsid({ csrPem, otp }) {
      const r = await post('/compliance', { headers: { OTP: String(otp) }, body: { csr: b64(csrPem) } });
      if (!r.ok) {
        const list = r.json?.errors || [];
        const first = list[0] || {};
        // "Invalid-OTP" is the documented wrong-code answer; the documents give no code for an expired code, so that is
        // told apart only by its wording
        if (/expire/i.test(first.message || '')) throw new ZatcaApiError('expired_otp', first.message);
        if (first.code === 'Invalid-OTP' || first.code === 'Missing-OTP') throw new ZatcaApiError('wrong_otp', first.message);
      }
      return certificateAnswer(r);
    },

    async submitComplianceInvoice({ certificate, secret, invoiceHash, uuid, xmlBase64 }) {
      const r = await post('/compliance/invoices', {
        headers: { Authorization: basic(certificate, secret) },
        body: { invoiceHash, uuid, invoice: xmlBase64 },
      });
      if (r.status === 401 || r.status === 403) throw new ZatcaApiError('rejected', reasons(r.json).join(' ') || 'ZATCA did not accept the certificate.');
      const status = r.json?.validationResults?.status;
      const passed = r.ok && (status === 'PASS' || status === 'WARNING');
      const messages = reasons(r.json);
      const warnings = (r.json?.validationResults?.warningMessages || []).map((w) => [w.code, w.message].filter(Boolean).join(': '));
      return { passed, messages: passed ? warnings : messages.length ? messages : [`ZATCA answered ${r.status}.`] };
    },

    // Clearance (standard invoices, credit and debit notes) and Reporting (simplified ones), as clearance.pdf and
    // reporting.pdf show them:
    //   POST {base}/invoices/clearance/single   headers: Authorization (Basic), Accept-Version: V2, Accept-Language, Clearance-Status: 1
    //   POST {base}/invoices/reporting/single   same headers
    //   body {invoiceHash, uuid, invoice (Base64 XML)}
    //   200 cleared / reported, 202 the same with warnings, 208 clearance: hash already submitted, 409 reporting: already reported,
    //   303 clearance is switched off (use reporting), 400 rejected, 401 bad credentials, 406 wrong version, 5xx server error.
    // Returns { outcome, httpStatus, messages, warnings, errors, clearedXml? }:
    //   outcome: accepted | duplicate | use_reporting | rejected | retry | credentials
    //   "retry" = nothing was decided (network error, timeout, 429, 5xx): send the very same document again.
    async submitDocument({ kind, certificate, secret, invoiceHash, uuid, xmlBase64, clearanceStatus = '1', language = 'en' }) {
      const path = kind === 'clearance' ? '/invoices/clearance/single' : '/invoices/reporting/single';
      const startedAt = new Date();
      let r;
      try {
        r = await post(path, {
          headers: { Authorization: basic(certificate, secret), 'Accept-Language': language, 'Clearance-Status': clearanceStatus },
          body: { invoiceHash, uuid, invoice: xmlBase64 },
        });
      } catch (err) {
        return { outcome: 'retry', httpStatus: 0, startedAt, endedAt: new Date(), messages: [], warnings: [], errors: [], note: err.code === 'unavailable' ? 'ZATCA could not be reached.' : 'ZATCA did not answer in time.' };
      }
      const endedAt = new Date();
      const v = r.json?.validationResults || {};
      const pick = (list) => (list || []).map((m) => ({ code: m.code || '', category: m.category || '', message: m.message || '', type: m.type || '' }));
      const warnings = pick(v.warningMessages);
      const errors = pick(v.errorMessages);
      if (!errors.length && r.json?.errors) errors.push(...pick(r.json.errors));
      if (!errors.length && r.json?.message && r.status >= 400) errors.push({ code: r.json.code || '', category: r.json.category || '', message: r.json.message, type: 'ERROR' });
      const base = { httpStatus: r.status, startedAt, endedAt, warnings, errors, validationStatus: v.status || '' };
      if (r.status === 429 || r.status === 408 || r.status >= 500) return { ...base, outcome: 'retry', note: `ZATCA answered ${r.status}.` };
      if (r.status === 200 || r.status === 202) {
        const cleared = kind === 'clearance' ? r.json?.clearedInvoice : null;
        if (kind === 'clearance' && !cleared) return { ...base, outcome: 'retry', note: 'ZATCA said cleared but sent no cleared document.' };
        return { ...base, outcome: 'accepted', clearedXml: cleared ? fromB64(cleared) : '' };
      }
      if (r.status === 208 || (r.status === 409 && kind === 'reporting')) return { ...base, outcome: 'duplicate', clearedXml: kind === 'clearance' && r.json?.clearedInvoice ? fromB64(r.json.clearedInvoice) : '' };
      if (r.status === 303 && kind === 'clearance') return { ...base, outcome: 'use_reporting', note: r.json?.message || '' };
      if (r.status === 401 || r.status === 403) return { ...base, outcome: 'credentials' };
      if (r.status === 406) return { ...base, outcome: 'retry', note: 'ZATCA does not accept this version header.' };
      return { ...base, outcome: 'rejected' };
    },

    // Renewal (renewal.pdf, "Production CSID (Renewal) API"):
    //   PATCH {base}/production/csids   headers: OTP, Accept-Version: V2, Accept-Language, Authorization (Basic)   body {csr}
    //   200 -> the new certificate and secret;  428 -> NOT_COMPLIANT: a compliance certificate and secret come back (the
    //   compliance tests are needed);  400 bad code or request;  401 bad credentials;  406 wrong version.
    // The PDF lists no Authorization header; the real sandbox answers 401 without one and 200 with the CURRENT production
    // certificate and its secret as Basic credentials (checked with scripts/live/renew-probe.mjs). The sandbox issues
    // the certificate at once and never answers 428, so what follows a 428 is UNCONFIRMED until simulation (see renewal.js).
    async renewProductionCsid({ csrPem, otp, certificate, secret }) {
      const r = await send('PATCH', '/production/csids', {
        headers: { OTP: String(otp), Authorization: basic(certificate, secret) },
        body: { csr: b64(csrPem) },
      });
      if (r.status === 428) {
        const j = r.json?.value || r.json || {};
        if (!j.binarySecurityToken || !j.secret) throw new ZatcaApiError('rejected', 'ZATCA asked for compliance checks but sent no certificate to run them with.');
        return {
          kind: 'not_compliant',
          complianceCertificate: fromB64(j.binarySecurityToken),
          complianceSecret: String(j.secret),
          requestId: j.requestID ? String(j.requestID) : '',
        };
      }
      if (r.status === 401 || r.status === 403) throw new ZatcaApiError('credentials', reasons(r.json).join(' ') || 'ZATCA did not accept the current certificate.');
      if (!r.ok) {
        const first = (r.json?.errors || [])[0] || {};
        if (/expire/i.test(first.message || '')) throw new ZatcaApiError('expired_otp', first.message);
        if (first.code === 'Invalid-OTP' || first.code === 'Missing-OTP') throw new ZatcaApiError('wrong_otp', first.message);
      }
      return { kind: 'issued', ...certificateAnswer(r) };
    },

    async requestProductionCsid({ certificate, secret, requestId }) {
      const r = await post('/production/csids', {
        headers: { Authorization: basic(certificate, secret) },
        body: { compliance_request_id: String(requestId) },
      });
      return certificateAnswer(r);
    },
  };
}

export const defaultZatcaClient = createZatcaClient();
