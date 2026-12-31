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
export function resetSwitches() {
  state.unreachable = false;
  state.clockOffsetMs = 0;
}

// "now" as the sender and the 12-hour alert see it
export const now = () => new Date(Date.now() + (deployed() ? 0 : state.clockOffsetMs));
export const switchState = () => ({ unreachable: isUnreachable(), clockOffsetHours: deployed() ? 0 : state.clockOffsetMs / 3600000 });
