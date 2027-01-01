// The reminder at the top of every screen, right under the top bar. It stays in the page flow (so it never covers content
// or buttons) and cannot be dismissed.
//  - Phase 1: "ZATCA Phase 2 is not set up" (goes away when the company is Phase 2).
//  - Phase 2: from 14 days before the certificate ends, "expires in X days" with "Renew now" for the owner; and once it
//    has ended, a red "expired" one.
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Bi, BiLines } from './Bilingual.jsx';
import { daysLeftText, saudiDate, useCertificate } from './certificate.js';

export default function ZatcaBanner() {
  const { user } = useAuth();
  const z = user?.company?.zatca;
  const owner = user?.role === 'owner';
  const cert = useCertificate(Boolean(user?.company) && z?.phase === 2);
  if (!user?.company || !z) return null;

  if (z.phase === 2) {
    if (!cert || (cert.state !== 'soon' && cert.state !== 'expired')) return null;
    const expired = cert.state === 'expired';
    const left = daysLeftText(cert);
    return (
      <div className={`phase2-banner ${expired ? '' : 'warn'}`} role="alert">
        <span className="phase2-banner-text">
          <strong>
            {expired
              ? <BiLines en="Your ZATCA certificate has expired. New invoices and notes can’t be issued until you renew it." ar="انتهت صلاحية شهادة الهيئة. لا يمكن إصدار فواتير أو إشعارات جديدة حتى تجدّدها." />
              : <BiLines
                  en={cert.daysLeft <= 1 && left.en === 'Expires today' ? 'Your ZATCA certificate expires today.' : `Your ZATCA certificate expires in ${cert.daysLeft} ${cert.daysLeft === 1 ? 'day' : 'days'} (${saudiDate(cert.expiresAt)}).`}
                  ar={cert.daysLeft <= 1 && left.en === 'Expires today' ? 'تنتهي صلاحية شهادة الهيئة اليوم.' : `تنتهي صلاحية شهادة الهيئة خلال ${cert.daysLeft} ${cert.daysLeft === 1 ? 'يوم' : 'أيام'} (${saudiDate(cert.expiresAt)}).`}
                />}
          </strong>
          {!owner && <BiLines en="Ask your workspace owner to renew it." ar="اطلب من مالك مساحة العمل تجديدها." />}
        </span>
        {owner && (
          <Link to="/zatca-settings?renew=1" className="phase2-banner-btn">
            <Bi en="Renew now" ar="جدّد الآن" />
          </Link>
        )}
      </div>
    );
  }

  return (
    <div className="phase2-banner" role="alert">
      <span className="phase2-banner-text">
        <strong>
          {z.setupStarted
            ? <BiLines en="ZATCA Phase 2 setup is not finished." ar="لم يكتمل إعداد المرحلة الثانية مع هيئة الزكاة." />
            : <BiLines en="ZATCA Phase 2 integration is not set up yet." ar="الربط مع المرحلة الثانية لهيئة الزكاة لم يتم إعداده بعد." />}
        </strong>
        {!owner && <BiLines en="Ask your workspace owner to set it up." ar="اطلب من مالك مساحة العمل إعداده." />}
      </span>
      {owner && (
        <Link to="/zatca-settings" className="phase2-banner-btn">
          <Bi en="Set up now" ar="الإعداد الآن" />
        </Link>
      )}
    </div>
  );
}
