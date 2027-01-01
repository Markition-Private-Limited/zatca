// Two switches for development and tests only: "ZATCA is unreachable" and "move the clock forward".
// They do nothing on a deployed server (production, staging or Vercel): asking for them there is refused, and the
// clock and the line to ZATCA behave as normal.
const state = { unreachable: false, clockOffsetMs: 0 };

export const deployed = () => process.env.NODE_ENV === 'production' || process.env.STAGING === 'true' || Boolean(process.env.VERCEL);

function guard() {
  if (deployed()) throw new Error('The development switches are not available on a deployed server.');
}

export function setUnreachable(on) {
  guard();
  state.unreachable = Boolean(on);
}
export const isUnreachable = () => !deployed() && state.unreachable;

export function advanceClock(hours) {
  guard();
  const h = Number(hours);
  if (!Number.isFinite(h) || h < 0 || h > 24 * 30) throw new Error('Give a number of hours between 0 and 720.');
  state.clockOffsetMs += h * 3600 * 1000;
}
// Development and tests only: pretend a company's signing certificate ends on another date. Held in memory only: nothing
// is saved, so no stored certificate or date is ever changed, and a deployed server ignores it (it is refused there).
const expiryOverrides = new Map();
export function setCertificateExpiry(companyId, date) {
  guard();
  if (date === null || date === undefined) return void expiryOverrides.delete(String(companyId));
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) throw new Error('Give a valid date.');
  expiryOverrides.set(String(companyId), d);
}
// a renewal gives the company a new certificate, so a pretend date for the old one is forgotten (nothing to refuse: it only clears memory)
export const forgetCertificateExpiry = (companyId) => void expiryOverrides.delete(String(companyId));
export const certificateExpiryOverride = (companyId) => (deployed() ? null : expiryOverrides.get(String(companyId)) || null);

export function resetSwitches() {
  state.unreachable = false;
  state.clockOffsetMs = 0;
  expiryOverrides.clear();
}

// "now" as the sender and the 12-hour alert see it
export const now = () => new Date(Date.now() + (deployed() ? 0 : state.clockOffsetMs));
export const switchState = () => ({ unreachable: isUnreachable(), clockOffsetHours: deployed() ? 0 : state.clockOffsetMs / 3600000 });
