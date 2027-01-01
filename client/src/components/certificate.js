// Shared bits for the certificate dates: how they are written, and a hook that keeps the banner and the bell up to date.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';

const EVENT = 'zatca-certificate-changed';
// tell every screen that the certificate (or its reminders) changed, e.g. after a renewal
export const certificateChanged = () => window.dispatchEvent(new Event(EVENT));

const riyadh = { timeZone: 'Asia/Riyadh' };
// "31 Dec 2031, 00:00", in Saudi time like the rest of the app
export const saudiDateTime = (iso) =>
  new Date(iso).toLocaleString('en-GB', { ...riyadh, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
export const saudiTime = (iso) => new Date(iso).toLocaleTimeString('en-GB', { ...riyadh, hour: '2-digit', minute: '2-digit', hour12: false });
// how much of the certificate's life has passed, 0 to 100
export const lifePassed = (c) => {
  if (!c?.startsAt || !c?.expiresAt) return 0;
  const a = new Date(c.startsAt).getTime();
  const b = new Date(c.expiresAt).getTime();
  return Math.max(0, Math.min(100, ((Date.now() - a) / (b - a)) * 100));
};
export const saudiDate = (iso) => new Date(iso).toLocaleDateString('en-GB', { ...riyadh, day: 'numeric', month: 'short', year: 'numeric' });
const dayKey = (d) => new Date(d).toLocaleDateString('en-CA', riyadh);

// how long is left, in words: { en, ar, tone: 'ok' | 'soon' | 'expired' }
export function daysLeftText(c) {
  if (!c || c.state === 'unknown') return { en: 'Unknown', ar: 'غير معروف', tone: 'soon' };
  if (c.state === 'expired') return { en: 'Expired', ar: 'منتهية', tone: 'expired' };
  if (dayKey(c.expiresAt) === dayKey(new Date())) return { en: 'Expires today', ar: 'تنتهي اليوم', tone: 'soon' };
  const n = c.daysLeft;
  return { en: n === 1 ? '1 day left' : `${n} days left`, ar: n === 1 ? 'يوم واحد متبقٍ' : `${n} يومًا متبقيًا`, tone: c.state === 'soon' ? 'soon' : 'ok' };
}

// the certificate summary of the signed-in company (null until known, or when there is none)
export function useCertificate(enabled) {
  const [certificate, setCertificate] = useState(null);
  const load = useCallback(() => {
    api.zatcaCertificate().then((r) => setCertificate(r.certificate || null)).catch(() => {});
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    load();
    window.addEventListener(EVENT, load);
    return () => window.removeEventListener(EVENT, load);
  }, [enabled, load]);
  return enabled ? certificate : null;
}
