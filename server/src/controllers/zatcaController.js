import { Company } from '../models/Company.js';
import { audit } from '../models/AuditLog.js';
import { HttpError } from '../utils/http.js';
import { certificateSummary } from '../zatca/expiry.js';
import { renewCertificate } from '../zatca/renewal.js';
import { begin, completeProduction, publicStatus, restart, runTests, submitOtp } from '../zatca/onboarding.js';

// The ZATCA Phase 2 setup, for the company's owner only. The company is always the signed-in user's own, never one
// named in the request, so one company can never reach another's keys, certificates or setup.
// `deps` lets the tests plug in a stand-in for ZATCA.
export function zatcaController(deps = {}) {
  const company = async (req) => {
    const c = await Company.findById(req.user.companyId);
    if (!c) throw new HttpError(404, 'Company not found.');
    return c;
  };
  const log = (req) => (action, detail) => audit(req, action, null, detail);
  const ctx = (req) => ({ ...deps, log: log(req) });

  return {
    status: async (req, res) => res.json(await publicStatus(await company(req), deps)),

    // just the certificate's dates, for the banner and the dashboard: every signed-in member of the company may see them
    certificate: async (req, res) => res.json({ certificate: await certificateSummary(req.user.companyId) }),

    start: async (req, res) => {
      const c = await company(req);
      await begin(c);
      await audit(req, 'zatca.setup_started', null, 'ZATCA setup opened.');
      res.json(await publicStatus(c, deps));
    },

    otp: async (req, res) => {
      const c = await company(req);
      await submitOtp(c, req.body?.otp, { ...ctx(req), industry: req.body?.industry });
      res.json(await publicStatus(c, deps));
    },

    tests: async (req, res) => {
      const c = await company(req);
      await runTests(c, ctx(req));
      res.json(await publicStatus(c, deps));
    },

    finish: async (req, res) => {
      const c = await company(req);
      await completeProduction(c, ctx(req));
      res.json(await publicStatus(await company(req), deps));
    },

    // renewal of the certificate: a new one-time code from ZATCA's portal
    renew: async (req, res) => {
      const c = await company(req);
      await renewCertificate(c, req.body?.otp, ctx(req));
      res.json(await publicStatus(await company(req), deps));
    },

    restart: async (req, res) => {
      const c = await company(req);
      await restart(c, ctx(req));
      res.json(await publicStatus(c, deps));
    },
  };
}
