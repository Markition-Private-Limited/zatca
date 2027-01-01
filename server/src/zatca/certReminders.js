import { ZatcaOnboarding } from '../models/ZatcaOnboarding.js';
import { User } from '../models/User.js';
import { Notification, EmailOutbox } from '../models/Notification.js';
import { ROLES } from '../constants/roles.js';
import { sendEmail } from '../utils/email.js';
import { certificateSummary } from './expiry.js';
import { saudiDate } from './issue.js';
import * as dev from './devSwitches.js';

// Reminders about the certificate a company signs with: 30, 14 and 3 days before it ends, and on the day it ends.
// Each one is made once per person and certificate (the unique key), so running the job again never repeats it.
// Every reminder is also queued as an email; the queue is only emptied when email is switched on (EMAIL_ENABLED=true).

const time = (d) => new Date(d).toLocaleTimeString('en-GB', { timeZone: 'Asia/Riyadh', hour: '2-digit', minute: '2-digit' });

export function reminderText(milestone, expiresAt, now) {
  const date = saudiDate(expiresAt);
  const ended = new Date(expiresAt).getTime() <= new Date(now).getTime();
  if (milestone === 0 && ended) {
    return {
      level: 'danger',
      titleEn: 'Your ZATCA certificate has expired',
      titleAr: 'انتهت صلاحية شهادة الهيئة',
      bodyEn: `It expired on ${date}. New invoices and notes can’t be issued until you renew it. Renew it now in ZATCA settings.`,
      bodyAr: `انتهت صلاحيتها في ${date}. لا يمكن إصدار فواتير أو إشعارات جديدة حتى تجدّدها. جدّدها الآن من إعدادات الزكاة.`,
    };
  }
  if (milestone === 0) {
    return {
      level: 'danger',
      titleEn: 'Your ZATCA certificate expires today',
      titleAr: 'تنتهي صلاحية شهادة الهيئة اليوم',
      bodyEn: `It ends today at ${time(expiresAt)} (Saudi time). Renew it now in ZATCA settings, or new invoices can’t be issued.`,
      bodyAr: `تنتهي اليوم الساعة ${time(expiresAt)} بتوقيت السعودية. جدّدها الآن من إعدادات الزكاة وإلا تعذّر إصدار فواتير جديدة.`,
    };
  }
  return {
    level: milestone <= 3 ? 'danger' : 'warning',
    titleEn: `Your ZATCA certificate expires in ${milestone} days`,
    titleAr: `تنتهي صلاحية شهادة الهيئة خلال ${milestone} يومًا`,
    bodyEn: `It ends on ${date}. Renew it in ZATCA settings before then, so invoicing carries on without a break.`,
    bodyAr: `تنتهي في ${date}. جدّدها من إعدادات الزكاة قبل ذلك حتى تستمر الفوترة دون انقطاع.`,
  };
}

// One pass over every connected company. Returns counts only.
export async function certificateReminders(now = dev.now()) {
  const list = await ZatcaOnboarding.find({ status: 'connected' }).select('companyId');
  let created = 0;
  let queued = 0;
  for (const ob of list) {
    try {
      const s = await certificateSummary(ob.companyId, { now });
      if (!s || s.milestone === null || s.milestone === undefined) continue;
      const text = reminderText(s.milestone, s.expiresAt, now);
      const key = `zatca-cert:${s.serial}:${s.milestone}`;
      const owners = await User.find({ companyId: ob.companyId, role: ROLES.OWNER, status: 'active' }).select('email');
      for (const u of owners) {
        try {
          await Notification.create({ companyId: ob.companyId, userId: u._id, kind: 'zatca.certificate', key, level: text.level, titleEn: text.titleEn, titleAr: text.titleAr, bodyEn: text.bodyEn, bodyAr: text.bodyAr, link: '/zatca-settings' });
          created += 1;
          console.warn(`[REMINDER] ZATCA certificate for company ${ob.companyId}: ${s.milestone === 0 ? 'expires today or has expired' : `${s.milestone}-day reminder`}`);
        } catch (err) {
          if (err.code !== 11000) throw err; // already made on an earlier run
        }
        try {
          await EmailOutbox.create({ companyId: ob.companyId, userId: u._id, to: u.email, subject: text.titleEn, text: `${text.bodyEn}\n\n${text.titleAr}\n${text.bodyAr}`, key });
          queued += 1;
        } catch (err) {
          if (err.code !== 11000) throw err;
        }
      }
    } catch (err) {
      console.error(`[REMINDER] could not check company ${ob.companyId}: ${err.message}`);
    }
  }
  return { checked: list.length, created, queued };
}

export const emailEnabled = () => process.env.EMAIL_ENABLED === 'true';

// Sends what is queued, but only when email is switched on. While it is off the queue just grows a little and waits.
export async function sendQueuedEmails({ send = sendEmail, max = 25 } = {}) {
  if (!emailEnabled()) return { enabled: false, waiting: await EmailOutbox.countDocuments({ status: 'queued' }) };
  const due = await EmailOutbox.find({ status: 'queued' }).sort({ createdAt: 1 }).limit(max);
  let sent = 0;
  for (const m of due) {
    try {
      await send({ to: m.to, subject: m.subject, text: m.text });
      await EmailOutbox.updateOne({ _id: m._id }, { $set: { status: 'sent', sentAt: new Date() }, $inc: { attempts: 1 } });
      sent += 1;
    } catch {
      await EmailOutbox.updateOne({ _id: m._id }, { $set: { status: m.attempts >= 4 ? 'failed' : 'queued' }, $inc: { attempts: 1 } });
    }
  }
  return { enabled: true, sent };
}
