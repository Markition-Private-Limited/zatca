// The dashboard for signed-in companies: this month against last month, six months of sales and VAT, recent invoices.
// Every figure comes from the server, from issued documents only, with credit notes subtracted.
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useText } from '../context/LanguageContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../api/client.js';
import { useLoad } from '../data/useLoad.js';
import { plain, riyadhDate, riyadhToday, sar, shownStatus, typeLabel } from '../data/invoiceFormat.js';
import { Bi, BiLines, Name, PageTitle } from '../components/Bilingual.jsx';
import Dropdown from '../components/Dropdown.jsx';
import SalesVatChart from '../components/SalesVatChart.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { daysLeftText, saudiDateTime } from '../components/certificate.js';
import { ErrorState, LoadingState } from '../components/RecordStates.jsx';
import { IconArrowRight, IconCalendar, IconDocument, IconPercent, IconPlus, IconShield, IconTrend, IconUsers, IconWallet } from '../components/icons.jsx';

const MONTH_NAMES = [
  ['Jan', 'يناير'], ['Feb', 'فبراير'], ['Mar', 'مارس'], ['Apr', 'أبريل'], ['May', 'مايو'], ['Jun', 'يونيو'],
  ['Jul', 'يوليو'], ['Aug', 'أغسطس'], ['Sept', 'سبتمبر'], ['Oct', 'أكتوبر'], ['Nov', 'نوفمبر'], ['Dec', 'ديسمبر'],
];
const monthLabel = (key) => {
  const [en, ar] = MONTH_NAMES[Number(key.slice(5, 7)) - 1];
  return { en, ar };
};
// "2026-12" for the month `back` months before the current one in Riyadh
const monthKey = (back) => {
  const [y, m] = riyadhToday().split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 - back, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};
const periods = () => [0, 1, 2].map((back) => {
  const key = monthKey(back);
  const { en, ar } = monthLabel(key);
  return { value: key, label: <Bi en={back === 0 ? 'This month' : `${en} ${key.slice(0, 4)}`} ar={back === 0 ? 'هذا الشهر' : `${ar} ${key.slice(0, 4)}`} /> };
});

const percent = (n) => (n === null || n === undefined ? null : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);

function StatCard({ icon, iconBg, iconColor, change, en, ar, value, unit, prior }) {
  const trend = percent(change);
  return (
    <section className="stat-card">
      <div className="stat-top">
        <span className="stat-icon" style={{ background: iconBg, color: iconColor }}>{icon}</span>
        {trend && <span className="stat-trend"><IconTrend /> <bdi dir="ltr">{trend}</bdi></span>}
      </div>
      <h2 className="stat-label"><Bi en={en} ar={ar} /></h2>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      <p className="stat-compare">
        <BiLines
          en={`vs. ${prior}${unit ? ' SAR' : ''} prior month`}
          ar={`مقابل ${prior}${unit ? ' ر.س' : ''} في الشهر السابق`}
        />
      </p>
    </section>
  );
}

export default function Dashboard() {
  const t = useText();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [month, setMonth] = useState(monthKey(0));
  const load = useLoad(() => api.dashboard(month), [month]);
  const cashier = user.role === 'cashier';

  const canCreate = ['owner', 'accountant', 'cashier'].includes(user.role) && user.company.isProfileComplete && user.company.isTrialActive !== false;
  const firstName = user.email.split('@')[0];
  const d = load.data;

  return (
    <div className="content wide-content dashboard">
      <div className="dash-header">
        <PageTitle
          eyebrow={{ en: 'Workspace overview', ar: 'نظرة عامة على مساحة العمل' }}
          en={`Welcome back, ${firstName}`}
          ar={`مرحبًا بعودتك، ${firstName}`}
          sub="Here's what's happening with your invoicing today."
          subAr="إليك مستجدات فواتيرك اليوم."
        />
        <div className="dash-actions">
          <Dropdown label="Dashboard month" icon={<IconCalendar />} options={periods()} value={month} onChange={setMonth} />
          {['owner', 'accountant', 'cashier'].includes(user.role) && (
            <button
              type="button"
              className="new-invoice"
              disabled={!canCreate}
              title={!user.company.isProfileComplete ? t('Complete your company profile first.', 'أكمل ملف الشركة أولًا.') : user.company.isTrialActive === false ? t('Your trial has ended.', 'انتهت الفترة التجريبية') : ''}
              onClick={() => navigate('/invoices/new')}
            >
              <IconPlus /> <Bi en="New invoice" ar="فاتورة جديدة" />
            </button>
          )}
        </div>
      </div>

      {!user.company.isProfileComplete && (
        <div className="error" style={{ marginTop: 16 }}>
          <BiLines
            en={<>Your company profile is incomplete. {user.role === 'owner' && <><Link to="/company-setup">Complete it</Link> before creating invoices.</>}</>}
            ar={<>ملف الشركة غير مكتمل. {user.role === 'owner' && <><Link to="/company-setup">أكمله</Link> قبل إنشاء الفواتير.</>}</>}
          />
        </div>
      )}
      {user.company.isTrialActive === false && (
        <div className="error" style={{ marginTop: 16 }}>
          <BiLines
            en="Your trial has ended. You can still view and download your invoices, but you can't issue new ones."
            ar="انتهت الفترة التجريبية. لا يزال بإمكانك عرض فواتيرك وتنزيلها، لكن لا يمكنك إصدار فواتير جديدة."
          />
        </div>
      )}

      {load.status === 'loading' && !d && <LoadingState noun={{ en: 'the dashboard', ar: 'لوحة التحكم' }} />}
      {load.status === 'error' && <ErrorState noun={{ en: 'the dashboard', ar: 'لوحة التحكم' }} error={load.error} onRetry={load.reload} />}

      {d && (
        <>
          <div className="stat-grid" style={{ opacity: load.status === 'loading' ? 0.6 : 1 }}>
            <StatCard icon={<IconWallet />} iconBg="#f0e9ff" iconColor="#673acd" change={d.changes.sales} value={plain(d.current.sales)} unit="SAR" en="Total sales" ar="إجمالي المبيعات" prior={plain(d.previous.sales)} />
            <StatCard icon={<IconPercent />} iconBg="#e8f1ff" iconColor="#315fa7" change={d.changes.vat} value={plain(d.current.vat)} unit="SAR" en="VAT collected" ar="الضريبة المحصّلة" prior={plain(d.previous.vat)} />
            <StatCard icon={<IconDocument />} iconBg="#e3f6f0" iconColor="#207359" change={d.changes.invoices} value={String(d.current.invoices)} en="Invoices issued" ar="الفواتير الصادرة" prior={d.previous.invoices} />
            {!cashier && (
              <StatCard icon={<IconUsers />} iconBg="#fcecf4" iconColor="#9b416b" change={d.changes.customers} value={String(d.current.customers)} en="Active customers" ar="العملاء النشطون" prior={d.previous.customers} />
            )}
          </div>

          <div className="dash-grid" style={{ marginTop: 20 }}>
            <div className="card" style={{ marginTop: 0 }}>
              <h3><Bi en="Sales &amp; VAT overview" ar="نظرة عامة على المبيعات والضريبة" /></h3>
              <p style={{ fontSize: 12.5, color: 'var(--text-faint)', marginTop: 2, marginBottom: 14 }}>
                <BiLines en="Six-month trend by issue date · SAR, after credit notes" ar="اتجاه ستة أشهر حسب تاريخ الإصدار · ريال، بعد الإشعارات الدائنة" />
              </p>
              <SalesVatChart months={d.series.map((s) => monthLabel(s.month))} sales={d.series.map((s) => s.sales)} vat={d.series.map((s) => s.vat)} />
            </div>

            <section className="card zatca-card">
              <svg aria-hidden="true" viewBox="0 0 180 146" className="zatca-watermark" fill="none">
                <path d="M121 2 178 25v31c0 43-33 69-57 81-24-12-57-38-57-81V25zM121 18l43 17v23c0 32-25 52-43 62-18-10-43-30-43-62V35zM121 34l29 12v15c0 21-16 37-29 44-13-7-29-23-29-44V46z" stroke="currentColor" strokeWidth="2" />
              </svg>
              <div className="zatca-top">
                <span className="zatca-mini-icon"><IconShield /></span>
                <span className="zatca-phase">{d.zatca?.phase === 2 ? <Bi en="Phase 2" ar="المرحلة الثانية" /> : <Bi en="Phase 1" ar="المرحلة الأولى" />}</span>
              </div>
              <h3 className="zatca-title"><Bi en="ZATCA status" ar="حالة الفوترة الإلكترونية" /></h3>
              <p className="zatca-sub">{d.zatca?.phase === 2 ? <Bi en="Connected to ZATCA (sandbox)" ar="متصل بهيئة الزكاة (البيئة التجريبية)" /> : <Bi en="Generation phase active" ar="مرحلة الإصدار سارية" />}</p>
              <div className="zatca-callout">
                {d.zatca?.phase === 2 ? (
                  <>
                    <BiLines
                      en={d.zatca.stats?.lastSubmittedAt ? `Last successful submission: ${new Date(d.zatca.stats.lastSubmittedAt).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', hour12: false })}` : 'Nothing has been sent to ZATCA yet.'}
                      ar={d.zatca.stats?.lastSubmittedAt ? `آخر إرسال ناجح: ${new Date(d.zatca.stats.lastSubmittedAt).toLocaleString('en-GB', { timeZone: 'Asia/Riyadh', hour12: false })}` : 'لم يُرسل شيء إلى الهيئة بعد.'}
                    />
                    {d.zatca.certificate?.expiresAt && (() => {
                      const left = daysLeftText(d.zatca.certificate);
                      return (
                        <span className={`zatca-cert ${left.tone}`}>
                          <span><Bi en="Signing certificate ends" ar="تنتهي شهادة التوقيع في" /> <b dir="ltr">{saudiDateTime(d.zatca.certificate.expiresAt)}</b></span>
                          <b className="zatca-cert-left"><Bi en={left.en} ar={left.ar} /></b>
                          {left.tone !== 'ok' && user.role === 'owner' && <Link to="/zatca-settings?renew=1" className="zatca-cert-renew"><Bi en="Renew now" ar="جدّد الآن" /></Link>}
                        </span>
                      );
                    })()}
                    <span className="zatca-card-grid">
                      <Link className={`zatca-stat ${d.zatca.stats?.pending ? 'is-wait' : ''}`} to="/invoices?status=pending"><strong>{d.zatca.stats?.pending ?? 0}</strong><Bi en="Pending" ar="قيد الانتظار" /></Link>
                      <Link className={`zatca-stat ${d.zatca.stats?.rejected ? 'is-bad' : ''}`} to="/invoices?status=rejected"><strong>{d.zatca.stats?.rejected ?? 0}</strong><Bi en="Rejected" ar="مرفوضة" /></Link>
                    </span>
                    {d.zatca.stats?.overdue > 0 && (
                      <b><BiLines en={`${d.zatca.stats.overdue} not reported after ${d.zatca.stats.overdueAfterHours} hours. Support has been told.`} ar={`${d.zatca.stats.overdue} لم يُبلَّغ عنها بعد ${d.zatca.stats.overdueAfterHours} ساعة. تم إبلاغ الدعم.`} /></b>
                    )}
                  </>
                ) : (
                  <BiLines
                    en="Phase 1 invoices carry a ZATCA QR code. Connection to ZATCA for clearance and reporting is Phase 2."
                    ar="تحمل فواتير المرحلة الأولى رمز QR الخاص بهيئة الزكاة. الربط مع الهيئة للاعتماد والإبلاغ هو المرحلة الثانية."
                  />
                )}
              </div>
              {user.role === 'owner' && (
                <Link to="/zatca-settings" className="zatca-link">
                  <Bi en="ZATCA settings" ar="إعدادات الزكاة والضريبة" /> <IconArrowRight />
                </Link>
              )}
            </section>
          </div>

          <section className="card recent-card">
            <div className="recent-head">
              <div>
                <h3>
                  <Bi
                    en={<>Recent invoices{cashier && <span className="recent-own"> (yours only)</span>}</>}
                    ar={<>أحدث الفواتير{cashier && <span className="recent-own"> (فواتيرك فقط)</span>}</>}
                  />
                </h3>
                <p><BiLines en="Your latest issued documents." ar="أحدث المستندات الصادرة." /></p>
              </div>
              <Link to="/invoices" className="recent-all">
                <Bi en="View all invoices" ar="عرض جميع الفواتير" /> <IconArrowRight />
              </Link>
            </div>
            {d.recent.length === 0 ? (
              <div className="empty-state"><BiLines en="No invoices yet." ar="لا توجد فواتير بعد." /></div>
            ) : (
              <div className="items-scroll">
                <table>
                  <tbody>
                    {d.recent.map((inv) => (
                      <tr key={inv.id}>
                        <td><Link to={`/invoices/${inv.id}`} className="recent-number">{inv.number}</Link></td>
                        <td className="muted"><Bi {...typeLabel(inv.docType, inv.invoiceType)} /></td>
                        <td>
                          {inv.customerNameEn || inv.customerNameAr
                            ? <Name className="item-name" en={inv.customerNameEn || inv.customerNameAr} ar={inv.customerNameAr} />
                            : <span className="muted"><Bi en="Walk-in customer" ar="عميل عابر" /></span>}
                        </td>
                        <td className="muted">{riyadhDate(inv.date)}</td>
                        <td className="num strong">{inv.docType === 'credit_note' ? '−' : ''}{sar(inv.grandTotal)}</td>
                        <td><StatusBadge status={shownStatus(inv)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
