import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { Notification } from '../models/Notification.js';
import { wrap } from '../utils/http.js';

// The bell: a person's own messages, newest first. Nobody can read or mark another person's.
const router = Router();

const shape = (n) => ({
  id: n._id, kind: n.kind, level: n.level, titleEn: n.titleEn, titleAr: n.titleAr, bodyEn: n.bodyEn, bodyAr: n.bodyAr,
  link: n.link, createdAt: n.createdAt, read: Boolean(n.readAt),
});

router.get('/', requireAuth, wrap(async (req, res) => {
  const [list, unread] = await Promise.all([
    Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(20),
    Notification.countDocuments({ userId: req.user._id, readAt: { $exists: false } }),
  ]);
  res.json({ unread, notifications: list.map(shape) });
}));

// mark all (or the ones listed in `ids`) as read
router.post('/read', requireAuth, wrap(async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.filter((i) => typeof i === 'string') : null;
  await Notification.updateMany({ userId: req.user._id, readAt: { $exists: false }, ...(ids ? { _id: { $in: ids } } : {}) }, { $set: { readAt: new Date() } });
  res.json({ ok: true });
}));

export default router;
