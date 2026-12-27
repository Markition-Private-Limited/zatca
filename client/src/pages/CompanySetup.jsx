import { useText } from '../context/LanguageContext.jsx';
import { useEffect, useState } from 'react';
import { api, files } from '../api/client.js';
import { DEMO } from '../demo.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isViewer } from '../access.js';
import { Bi, BiLines, Message, PageTitle } from '../components/Bilingual.jsx';
import { useToast } from '../components/Toast.jsx';

const LAYOUT_OPTIONS = { Standard: 'قياسي', Compact: 'مضغوط', Branded: 'بهوية الشركة' };

const emptyAddress = {
  buildingNumber: '',
  streetName: '',
  district: '',
  city: '',
  postalCode: '',
  additionalNumber: '',
  country: 'SA',
};

export default function CompanySetup() {
  const t = useText();
  const { user } = useAuth();
  const readOnly = isViewer(user.role);

  const [form, setForm] = useState({
    legalNameEn: '',
    legalNameAr: '',
    vatNumber: '',
    crNumber: '',
    address: emptyAddress,
  });
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  // The invoice layout preference is still a stub. The logo is real on a signed-in account: saved on the server and
  // printed on the PDFs. (The demo site has no server, so there it only previews.)
  const toast = useToast();
  const [logoPreview, setLogoPreview] = useState(null);
  const [layout, setLayout] = useState('Standard');
  const [logoError, setLogoError] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const isOwner = user.role === 'owner';

  const onLogoChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setLogoError('');
    if (DEMO) {
      const reader = new FileReader();
      reader.onload = () => setLogoPreview(reader.result);
      reader.readAsDataURL(file);
      return;
    }
    if (!['image/png', 'image/jpeg'].includes(file.type)) return setLogoError('The logo must be a PNG or JPG image.');
    if (file.size > 2 * 1024 * 1024) return setLogoError('The logo must be smaller than 2 MB.');
    setLogoBusy(true);
    try {
      const { hasLogo, logoUpdatedAt } = await api.uploadLogo(file);
      setStatus((c) => ({ ...c, hasLogo, logoUpdatedAt }));
      toast({ en: 'Logo saved', ar: 'تم حفظ الشعار' });
    } catch (err) {
      setLogoError(err.message);
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    setLogoError('');
    setLogoBusy(true);
    try {
      await api.deleteLogo();
      setStatus((c) => ({ ...c, hasLogo: false, logoUpdatedAt: null }));
      toast({ en: 'Logo removed', ar: 'تمت إزالة الشعار' });
    } catch (err) {
      setLogoError(err.message);
    } finally {
      setLogoBusy(false);
    }
  };

  useEffect(() => {
    api.getCompany().then(({ company }) => {
      setForm({
        legalNameEn: company.legalNameEn || '',
        legalNameAr: company.legalNameAr || '',
        vatNumber: company.vatNumber || '',
        crNumber: company.crNumber || '',
        address: { ...emptyAddress, ...company.address },
      });
      setStatus(company);
    });
  }, []);

  const onField = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const onAddressField = (e) =>
    setForm({ ...form, address: { ...form.address, [e.target.name]: e.target.value } });

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess(null);
    setLoading(true);
    try {
      const { company } = await api.updateCompany(form);
      setStatus(company);
      setSuccess({ en: 'Company profile saved.', ar: 'تم حفظ ملف الشركة.' });
    } catch (err) {
      setError(err.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="content settings">
      <PageTitle
        eyebrow={{ en: 'Settings', ar: 'الإعدادات' }}
        en="Company settings"
        ar="إعدادات الشركة"
        sub={
          <>
            Manage your seller information and VAT identity. These details appear on every invoice and must
            be complete before any invoice can be issued.
            {status && (
              <>
                {' '}
                <span className="badge" style={!status.isProfileComplete ? { background: '#fdecea', color: '#b3261e' } : undefined}>
                  {status.isProfileComplete ? <Bi en="complete" ar="مكتملة" /> : <Bi en="incomplete" ar="غير مكتملة" />}
                </span>
              </>
            )}
          </>
        }
        subAr="إدارة بيانات البائع والبيانات الضريبية لشركتك. تظهر هذه البيانات في كل فاتورة، ويجب استكمالها قبل إصدار أي فاتورة."
      />

      {readOnly && (
        <div className="readonly-banner" style={{ marginTop: 30 }}>
          <BiLines en="You have read-only access to company settings." ar="لديك صلاحية الاطلاع فقط على إعدادات الشركة." />
        </div>
      )}

      <div className="card">
        <h3><Bi en="Legal identity" ar="البيانات القانونية" /></h3>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
          <BiLines en="Your registered legal name in both languages." ar="الاسم القانوني المسجل لشركتك باللغتين." />
        </p>
        <form onSubmit={onSubmit}>
        <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0 }}>
          <div className="row">
            <div>
              <label><Bi en="Legal name (English)" ar="الاسم القانوني (بالإنجليزية)" /></label>
              <input name="legalNameEn" value={form.legalNameEn} onChange={onField} required />
            </div>
            <div>
              <label><Bi en="Legal name (Arabic)" ar="الاسم القانوني (بالعربية)" /></label>
              <input name="legalNameAr" value={form.legalNameAr} onChange={onField} required dir="rtl" />
            </div>
          </div>

          <div className="row">
            <div>
              <label><Bi en="VAT number" ar="الرقم الضريبي" /></label>
              <input name="vatNumber" value={form.vatNumber} onChange={onField} required pattern="3\d{13}3" />
              <p style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 6 }}>
                <BiLines en="Exactly 15 digits, starting and ending with 3." ar="15 رقمًا بالضبط، يبدأ وينتهي بالرقم 3." />
              </p>
            </div>
            <div>
              <label><Bi en="CR number" ar="رقم السجل التجاري" /></label>
              <input name="crNumber" value={form.crNumber} onChange={onField} required />
            </div>
          </div>

          <h3 style={{ marginTop: 28 }}><Bi en="National address" ar="العنوان الوطني" /></h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
            <BiLines en="Your registered business address for invoicing." ar="عنوان شركتك المسجل لأغراض الفوترة." />
          </p>

          <div className="row">
            <div>
              <label><Bi en="Building number" ar="رقم المبنى" /></label>
              <input name="buildingNumber" value={form.address.buildingNumber} onChange={onAddressField} required />
            </div>
            <div>
              <label><Bi en="Street name" ar="اسم الشارع" /></label>
              <input name="streetName" value={form.address.streetName} onChange={onAddressField} required />
            </div>
          </div>
          <div className="row">
            <div>
              <label><Bi en="District" ar="الحي" /></label>
              <input name="district" value={form.address.district} onChange={onAddressField} required />
            </div>
            <div>
              <label><Bi en="City" ar="المدينة" /></label>
              <input name="city" value={form.address.city} onChange={onAddressField} required />
            </div>
          </div>
          <div className="row">
            <div>
              <label><Bi en="Postal code" ar="الرمز البريدي" /></label>
              <input name="postalCode" value={form.address.postalCode} onChange={onAddressField} required />
            </div>
            <div>
              <label><Bi en="Additional number" ar="الرقم الإضافي" /></label>
              <input name="additionalNumber" value={form.address.additionalNumber} onChange={onAddressField} required />
            </div>
          </div>

          {error && <div className="error"><Message text={error} /></div>}
          {success && <div className="success"><BiLines {...success} /></div>}

          <button type="submit" disabled={loading}>
            {loading ? <Bi en="Saving..." ar="جارٍ الحفظ..." /> : <Bi en="Save settings" ar="حفظ الإعدادات" />}
          </button>
        </fieldset>
        </form>
      </div>

      <div className="card">
        <h3><Bi en="Branding & invoice layout" ar="الهوية البصرية وتخطيط الفاتورة" /></h3>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
          <BiLines
            en={DEMO ? "Preview only — logo and layout preference aren't saved on this demo." : 'The logo is printed on your invoice PDFs. The layout preference is not saved yet.'}
            ar={DEMO ? 'للمعاينة فقط — لا يُحفظ الشعار ولا التخطيط المفضل في هذا العرض التجريبي.' : 'يُطبع الشعار على ملفات PDF للفواتير. حفظ التخطيط المفضل غير متاح بعد.'}
          />
        </p>
        <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0 }}>
          <div className="row">
            <div>
              <label><Bi en="Company logo" ar="شعار الشركة" /></label>
              {(DEMO || isOwner) && (
                <input type="file" accept={DEMO ? 'image/*' : 'image/png,image/jpeg'} disabled={logoBusy} onChange={onLogoChange} />
              )}
              {!DEMO && <small className="logo-hint"><Bi en="PNG or JPG, under 2 MB" ar="PNG أو JPG، أقل من 2 ميجابايت" /></small>}
              {logoError && <small className="field-error" role="alert"><Message text={logoError} /></small>}
              {(DEMO ? logoPreview : status?.hasLogo) && (
                <div className="logo-current">
                  <img
                    src={DEMO ? logoPreview : files.logo(status.logoUpdatedAt)}
                    alt={t('Company logo', 'شعار الشركة')}
                    style={{ marginTop: 10, maxHeight: 60, maxWidth: 200, borderRadius: 8, border: '0.8px solid var(--border)' }}
                  />
                  {!DEMO && isOwner && (
                    <button type="button" className="secondary" disabled={logoBusy} onClick={removeLogo}>
                      <Bi en="Remove logo" ar="إزالة الشعار" />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div>
              <label><Bi en="Invoice layout preference" ar="التخطيط المفضل للفاتورة" /></label>
              <select value={layout} onChange={(e) => setLayout(e.target.value)}>
                {Object.entries(LAYOUT_OPTIONS).map(([en, ar]) => (
                  <option key={en} value={en}>
                    {t(en, ar)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </fieldset>
      </div>
    </div>
  );
}
