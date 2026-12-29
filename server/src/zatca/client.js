// The line to ZATCA. The wizard (onboarding.js) only talks to ZATCA through this interface, so it can be tested with a
// stand-in and the real calls can be added without touching the wizard.
//
// NOT BUILT YET, on purpose: the real calls need ZATCA's API description (the Swagger files on the Developer Portal):
// the addresses, header names and request and answer fields are not published anywhere that can be read without
// a Developer Portal login, and this project does not guess them. Until they are added, every call fails with
// "not_configured", and the wizard shows that plainly.
export class ZatcaApiError extends Error {
  // code: not_configured | wrong_otp | expired_otp | rejected | unavailable
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

const notConfigured = () => {
  throw new ZatcaApiError('not_configured', 'The connection to ZATCA is not set up on this server yet.');
};

export const defaultZatcaClient = {
  // -> { certificate, secret, requestId }
  async requestComplianceCsid() { notConfigured(); },
  // -> { passed, messages: [string] }
  async submitComplianceInvoice() { notConfigured(); },
  // -> { certificate, secret, requestId }
  async requestProductionCsid() { notConfigured(); },
};

// builds the certificate request (CSR) for a company. Not built yet: its fields (the certificate template name for the
// sandbox, the key curve) are to be taken from ZATCA's SDK sample configuration, not guessed.
export function defaultBuildCsr() {
  throw new ZatcaApiError('not_configured', 'The certificate request cannot be made yet: it waits for the settings in ZATCA’s SDK.');
}
