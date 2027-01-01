// The reminder at the top of every screen while a company is still in Phase 1. It stays in the page flow right under the
// top bar (so it never covers content or buttons), cannot be dismissed, and goes away as soon as the company is Phase 2.
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Bi, BiLines } from './Bilingual.jsx';

export default function ZatcaBanner() {
  const { user } = useAuth();
  const z = user?.company?.zatca;
  if (!user?.company || !z || z.phase === 2) return null;
  const owner = user.role === 'owner';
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
