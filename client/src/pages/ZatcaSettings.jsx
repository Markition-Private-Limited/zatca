import { useLang, useText } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Bi, BiLines, PageTitle } from '../components/Bilingual.jsx';

export default function ZatcaSettings() {
  const t = useText();
  const { user } = useAuth();
  const toast = useToast();
  const { lang } = useLang();
  const canManage = user.role === 'owner';

  return (
    <div className="content settings">
      <PageTitle
        eyebrow={{ en: 'Settings', ar: 'الإعدادات' }}
        en="ZATCA settings"
        ar="إعدادات الزكاة والضريبة"
        sub="Your e-invoicing compliance status with ZATCA."
        subAr="حالة التزامك بمتطلبات الفوترة الإلكترونية لدى هيئة الزكاة والضريبة والجمارك."
      />

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16 }}>
          <div
            style={{
              width: 44,
              height: 44,
              borderRadius: 10,
              background: 'var(--purple-tint)',
              color: 'var(--purple)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 20,
              flexShrink: 0,
            }}
          >
            🛡
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}><Bi en="Phase 1 — Generation" ar="المرحلة الأولى — الإصدار" /></h3>
              <span className="badge"><Bi en="Active" ar="سارية" /></span>
            </div>
            <p style={{ fontSize: 13.5, color: 'var(--text-muted)', marginTop: 8 }}>
              <BiLines
                en={
                  <>
                    Your workspace is currently in <strong>Phase 1</strong>: invoices are generated in a compliant
                    format, but not yet cleared or reported with ZATCA automatically. Phase 2 adds integration for
                    real-time clearance (B2B) and reporting (B2C) through the ZATCA platform.
                  </>
                }
                ar={
                  <>
                    مساحة عملك حاليًا في <strong>المرحلة الأولى</strong>: يتم إصدار الفواتير بصيغة متوافقة مع المتطلبات، لكن
                    لا يتم بعد اعتمادها أو الإبلاغ عنها تلقائيًا لدى هيئة الزكاة والضريبة والجمارك. تضيف المرحلة الثانية الربط
                    والتكامل لاعتماد فواتير المنشآت (B2B) لحظيًا والإبلاغ عن فواتير الأفراد (B2C) عبر منصة الهيئة.
                  </>
                }
              />
            </p>

            <div
              style={{
                marginTop: 16,
                background: 'var(--card-bg-tint)',
                border: '0.8px solid var(--border)',
                borderRadius: 'var(--radius-sm)',
                padding: 14,
              }}
            >
              <p style={{ margin: 0, fontSize: 13.5 }}>
                <BiLines
                  en="Set up Phase 2 to connect your workspace to ZATCA for clearance and reporting."
                  ar="قم بإعداد المرحلة الثانية (الربط والتكامل) لربط مساحة العمل بهيئة الزكاة والضريبة والجمارك من أجل الاعتماد والإبلاغ."
                />
              </p>
              <button
                disabled={!canManage}
                title={!canManage ? t('Only the workspace owner can set up Phase 2.', 'إعداد المرحلة الثانية متاح لمالك مساحة العمل فقط') : ''}
                onClick={() =>
                  toast({
                    info: true,
                    en: 'Demo only: Phase 2 onboarding is not implemented yet.',
                    ar: 'للعرض التجريبي فقط: إعداد المرحلة الثانية غير متاح بعد.',
                  })
                }
                style={{ marginTop: 12 }}
              >
                <Bi en="Set up Phase 2" ar="إعداد المرحلة الثانية" /> {lang === 'ar' ? '←' : '→'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {!canManage && (
        <div className="readonly-banner">
          <BiLines
            en="Only the workspace owner can change ZATCA settings."
            ar="تغيير إعدادات الزكاة والضريبة متاح لمالك مساحة العمل فقط."
          />
        </div>
      )}
    </div>
  );
}
