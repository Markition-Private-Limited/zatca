// How a document looks to the people using the app, from what ZATCA has said about it.
// Phase 1 documents have no `zatca` part and keep "draft" and "issued". A Phase 2 document is Pending, Cleared,
// Reported or Rejected. ("pending_submission" is what documents signed before sending existed carry: it means Pending.)
export const ZATCA_DISPLAY = Object.freeze(['pending', 'cleared', 'reported', 'rejected']);

export const zatcaStatusOf = (z) => (z ? (z.status === 'pending_submission' ? 'pending' : z.status || null) : null);
export const displayStatus = (inv) => (inv.status === 'issued' && inv.zatca ? zatcaStatusOf(inv.zatca) || 'issued' : inv.status);

// May this document be downloaded, printed, emailed or shared by link?
//  - Phase 1: yes once issued.
//  - Standard (Clearance): only after ZATCA cleared it (or accepted it through Reporting when clearance is off).
//  - Simplified (Reporting): at once, because the customer gets it instantly while it is reported in the background.
//  - Rejected: never.
export function shareState(inv) {
  if (inv.status !== 'issued') return { allowed: false, reason: 'NOT_ISSUED' };
  const s = zatcaStatusOf(inv.zatca);
  if (!inv.zatca || !s) return { allowed: true };
  if (s === 'rejected') return { allowed: false, reason: 'REJECTED' };
  if (s === 'cleared' || s === 'reported') return { allowed: true };
  return inv.invoiceType === 'standard' ? { allowed: false, reason: 'WAITING_FOR_ZATCA' } : { allowed: true };
}

export const SHARE_REFUSAL = {
  NOT_ISSUED: 'Only an issued document has a PDF, a QR code and a share link.',
  WAITING_FOR_ZATCA: 'Waiting for ZATCA clearance. A standard invoice can be downloaded, printed, emailed or shared only after ZATCA has cleared it.',
  REJECTED: 'ZATCA rejected this document, so it can’t be downloaded, printed, emailed or shared. Issue a corrected invoice instead.',
};
