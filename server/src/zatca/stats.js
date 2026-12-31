import { Invoice } from '../models/Invoice.js';
import { OVERDUE_AFTER_HOURS, PENDING } from './submission.js';

// the numbers the dashboard card and the ZATCA settings show (owner only)
export async function zatcaStats(companyId) {
  const rows = await Invoice.aggregate([
    { $match: { companyId, status: 'issued', 'zatca.status': { $exists: true } } },
    { $group: { _id: { $cond: [{ $eq: ['$zatca.status', 'pending_submission'] }, 'pending', '$zatca.status'] }, n: { $sum: 1 } } },
  ]);
  const count = Object.fromEntries(rows.map((r) => [r._id, r.n]));
  const last = await Invoice.findOne({ companyId, 'zatca.submittedAt': { $exists: true } }).sort({ 'zatca.submittedAt': -1 }).select('zatca.submittedAt').lean();
  const overdue = await Invoice.countDocuments({ companyId, 'zatca.status': { $in: PENDING }, 'zatca.overdueAlertedAt': { $exists: true } });
  const oldest = await Invoice.findOne({ companyId, 'zatca.status': { $in: PENDING } }).sort({ 'zatca.icv': 1 }).select('issuedAt').lean();
  return {
    pending: count.pending || 0,
    rejected: count.rejected || 0,
    cleared: count.cleared || 0,
    reported: count.reported || 0,
    overdue, // simplified invoices still not reported 12 hours after they were issued
    overdueAfterHours: OVERDUE_AFTER_HOURS,
    oldestPendingAt: oldest?.issuedAt || null,
    lastSubmittedAt: last?.zatca?.submittedAt || null,
  };
}
