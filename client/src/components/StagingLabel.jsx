// "Staging · ZATCA sandbox" on every screen of the staging site. It exists only when the site was built with
// VITE_STAGING=true; the live site never has it. It can't be clicked, so it never gets in the way of a button.
export default function StagingLabel() {
  if (import.meta.env.VITE_STAGING !== 'true') return null;
  return (
    <div className="staging-label" role="note">
      Staging · ZATCA sandbox <span className="ar" dir="rtl" lang="ar">بيئة تجريبية · صندوق الاختبار</span>
    </div>
  );
}
