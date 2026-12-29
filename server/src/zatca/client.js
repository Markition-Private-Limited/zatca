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
  async function post(path, { headers = {}, body }) {
    let res;
    try {
      res = await fetchImpl(`${baseUrl}${path}`, {
        method: 'POST',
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
