import { useText } from '../context/LanguageContext.jsx';
import { useEffect, useState } from 'react';
import { api, files } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isViewer } from '../access.js';
import { Bi, BiLines, Message, PageTitle } from '../components/Bilingual.jsx';
import { useToast } from '../components/Toast.jsx';
import { FieldError } from '../components/RecordStates.jsx';
import Modal from '../components/Modal.jsx';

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
  const { user, refresh } = useAuth();
  const readOnly = isViewer(user.role);

  const [form, setForm] = useState({
    legalNameEn: '',
    legalNameAr: '',
    vatNumber: '',
    crNumber: '',
    address: emptyAddress,
  });
  const [status, setStatus] = useState(null);
  const [vatTouched, setVatTouched] = useState(false);
  const [crTouched, setCrTouched] = useState(false);
  const [confirmVat, setConfirmVat] = useState(false); // the "this disconnects ZATCA" question
  const [savedProblems, setSavedProblems] = useState({}); // what is wrong with the address that was SAVED (not with what is being typed)
  const crProblem = /^\d{10}$/.test(form.crNumber) ? null : { en: 'The CR number must be exactly 10 digits.', ar: 'يجب أن يتكوّن رقم السجل التجاري من 10 أرقام بالضبط.' };
  const v = form.vatNumber;
  const vatProblem = /^3\d{13}3$/.test(v) ? null
    : !v ? { en: 'Enter your 15-digit VAT number.', ar: 'أدخل الرقم الضريبي المكوّن من 15 رقمًا.' }
    : v[0] !== '3' ? { en: 'A VAT number starts with 3.', ar: 'الرقم الضريبي يبدأ بالرقم 3.' }
    : v.length < 15 ? { en: `Too short: ${v.length} of 15 digits.`, ar: `الرقم قصير: ${v.length} من 15 رقمًا.` }
    : { en: 'A VAT number ends with 3.', ar: 'الرقم الضريبي ينتهي بالرقم 3.' };
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({}); // from the server, per field (keys like "address.postalCode")
  const [success, setSuccess] = useState(null);
  const [loading, setLoading] = useState(false);

  // The logo is saved on the server and printed on the PDFs.
  const toast = useToast();
  const [logoError, setLogoError] = useState('');
  const [logoBusy, setLogoBusy] = useState(false);
  const isOwner = user.role === 'owner';

  const onLogoChange = async (e) => {
    const input = e.target;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setLogoError('');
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
      // details saved before the Saudi address rules existed: flagged here until they are fixed
      setSavedProblems(company.addressProblems || {});
      setFieldErrors(Object.fromEntries(Object.entries(company.addressProblems || {}).map(([k, v]) => [`address.${k}`, v])));
    });
  }, []);

  const onField = (e) => setForm({ ...form, [e.target.name]: e.target.value });
  const onAddressField = (e) =>
    {
      setForm({ ...form, address: { ...form.address, [e.target.name]: e.target.value } });
      setFieldErrors((x) => ({ ...x, [`address.${e.target.name}`]: undefined }));
    }

  const save = async (confirmed) => {
    setError('');
    setFieldErrors({});
    setSuccess(null);
    setLoading(true);
    try {
      const { company } = await api.updateCompany(confirmed ? { ...form, confirmVatChange: true } : form);
      setStatus(company);
      setSavedProblems(company.addressProblems || {});
      setSuccess({ en: 'Company profile saved.', ar: 'تم حفظ ملف الشركة.' });
      if (confirmed) refresh(); // the reminder banner comes back: ZATCA has to be set up again
    } catch (err) {
      if (err.data?.code === 'VAT_CHANGE_DISCONNECTS_ZATCA') setConfirmVat(true);
      else {
        setFieldErrors(err.data?.fields || {});
        setError(err.data?.fields ? '' : err.data?.error || err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setVatTouched(true);
    setCrTouched(true);
    if (vatProblem) { document.querySelector('input[name=vatNumber]')?.focus(); return; }
    if (crProblem) { document.querySelector('input[name=crNumber]')?.focus(); return; }
    await save(false);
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
              <input
                name="vatNumber"
                inputMode="numeric"
                autoComplete="off"
                maxLength={15}
                value={form.vatNumber}
                onChange={(e) => setForm({ ...form, vatNumber: e.target.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 15) })}
                onBlur={() => setVatTouched(true)}
                required
                className={vatProblem && (vatTouched || form.vatNumber.length === 15) ? 'invalid' : ''}
                aria-invalid={vatProblem && (vatTouched || form.vatNumber.length === 15) ? true : undefined}
                aria-describedby="vat-help"
              />
              <p id="vat-help" className={vatProblem && (vatTouched || form.vatNumber.length === 15) ? 'field-error' : ''} style={vatProblem && (vatTouched || form.vatNumber.length === 15) ? { marginTop: 6 } : { fontSize: 12, color: 'var(--text-faint)', marginTop: 6 }}>
                {vatProblem && (vatTouched || form.vatNumber.length === 15)
                  ? <BiLines en={vatProblem.en} ar={vatProblem.ar} />
                  : <BiLines en={`Exactly 15 digits, starting and ending with 3. (${form.vatNumber.length}/15)`} ar={`15 رقمًا بالضبط، يبدأ وينتهي بالرقم 3. (${form.vatNumber.length}/15)`} />}
              </p>
            </div>
            <div>
              <label><Bi en="CR number" ar="رقم السجل التجاري" /></label>
              <input
                name="crNumber"
                inputMode="numeric"
                autoComplete="off"
                maxLength={10}
                value={form.crNumber}
                onChange={(e) => setForm({ ...form, crNumber: e.target.value.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '').slice(0, 10) })}
                onBlur={() => setCrTouched(true)}
                required
                className={crProblem && (crTouched || fieldErrors.crNumber) ? 'invalid' : ''}
                aria-invalid={crProblem && (crTouched || fieldErrors.crNumber) ? true : undefined}
              />
              {crProblem && (crTouched || fieldErrors.crNumber)
                ? <p className="field-error" style={{ marginTop: 6 }}><BiLines en={crProblem.en} ar={crProblem.ar} /></p>
                : <p style={{ fontSize: 12.5, color: 'var(--text-muted)', margin: '6px 0 0' }}><BiLines en="Exactly 10 digits." ar="10 أرقام بالضبط." /></p>}
            </div>
          </div>

          <h3 style={{ marginTop: 28 }}><Bi en="National address" ar="العنوان الوطني" /></h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
            <BiLines en="Your registered business address for invoicing." ar="عنوان شركتك المسجل لأغراض الفوترة." />
          </p>

          {Object.keys(savedProblems).length > 0 && (
            <div className="error" role="alert">
              <BiLines en="The saved address breaks the Saudi address rules (building number 4 digits, postal code 5 digits, additional number 4 digits, if you fill it in). Fix it before the next invoice can be issued." ar="العنوان المحفوظ يخالف قواعد العنوان الوطني السعودي (رقم المبنى 4 أرقام، الرمز البريدي 5 أرقام، الرقم الإضافي 4 أرقام إن أدخلته). صحّحه قبل إصدار الفاتورة التالية." />
            </div>
          )}
          <div className="row">
            <div>
              <label><Bi en="Building number" ar="رقم المبنى" /></label>
              <input name="buildingNumber" value={form.address.buildingNumber} onChange={onAddressField} required aria-invalid={Boolean(fieldErrors['address.buildingNumber'])} />
              <FieldError text={fieldErrors['address.buildingNumber']} />
            </div>
            <div>
              <label><Bi en="Street name" ar="اسم الشارع" /></label>
              <input name="streetName" value={form.address.streetName} onChange={onAddressField} required aria-invalid={Boolean(fieldErrors['address.streetName'])} />
              <FieldError text={fieldErrors['address.streetName']} />
            </div>
          </div>
          <div className="row">
            <div>
              <label><Bi en="District" ar="الحي" /></label>
              <input name="district" value={form.address.district} onChange={onAddressField} required aria-invalid={Boolean(fieldErrors['address.district'])} />
              <FieldError text={fieldErrors['address.district']} />
            </div>
            <div>
              <label><Bi en="City" ar="المدينة" /></label>
              <input name="city" value={form.address.city} onChange={onAddressField} required aria-invalid={Boolean(fieldErrors['address.city'])} />
              <FieldError text={fieldErrors['address.city']} />
            </div>
          </div>
          <div className="row">
            <div>
              <label><Bi en="Postal code" ar="الرمز البريدي" /></label>
              <input name="postalCode" value={form.address.postalCode} onChange={onAddressField} required aria-invalid={Boolean(fieldErrors['address.postalCode'])} />
              <FieldError text={fieldErrors['address.postalCode']} />
            </div>
            <div>
              <label><Bi en="Additional number (optional)" ar="الرقم الإضافي (اختياري)" /></label>
              <input name="additionalNumber" value={form.address.additionalNumber} onChange={onAddressField} aria-invalid={Boolean(fieldErrors['address.additionalNumber'])} />
              <FieldError text={fieldErrors['address.additionalNumber']} />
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

      {confirmVat && (
        <Modal title="Change the VAT number?" titleAr="تغيير الرقم الضريبي؟" onClose={() => setConfirmVat(false)}>
          <p>
            <BiLines
              en="Your company is connected to ZATCA. The ZATCA certificate belongs to the old VAT number, so changing it disconnects ZATCA. You will have to set up ZATCA again before new documents can be sent. Documents that are already waiting stay waiting until then."
              ar="شركتك متصلة بهيئة الزكاة. شهادة الهيئة تخص الرقم الضريبي القديم، لذلك يؤدي تغييره إلى قطع الاتصال بالهيئة. عليك إعداد الربط بالهيئة من جديد قبل إرسال مستندات جديدة. تبقى المستندات المنتظرة في الانتظار حتى ذلك الحين."
            />
          </p>
          <div className="modal-actions" style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
            <button type="button" className="secondary" onClick={() => setConfirmVat(false)}><Bi en="Cancel" ar="إلغاء" /></button>
            <button type="button" className="danger" disabled={loading} onClick={async () => { setConfirmVat(false); await save(true); }}>
              <Bi en="Change it and disconnect ZATCA" ar="تغييره وقطع الاتصال بالهيئة" />
            </button>
          </div>
        </Modal>
      )}

      <div className="card">
        <h3><Bi en="Branding" ar="الهوية البصرية" /></h3>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
          <BiLines en="The logo is printed on your invoice PDFs." ar="يُطبع الشعار على ملفات PDF للفواتير." />
        </p>
        <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0 }}>
          <div className="row">
            <div>
              <label><Bi en="Company logo" ar="شعار الشركة" /></label>
              {isOwner && (
                <input type="file" accept="image/png,image/jpeg" disabled={logoBusy} onChange={onLogoChange} />
              )}
              <small className="logo-hint"><Bi en="PNG or JPG, under 2 MB" ar="PNG أو JPG، أقل من 2 ميجابايت" /></small>
              {logoError && <small className="field-error" role="alert"><Message text={logoError} /></small>}
              {status?.hasLogo && (
                <div className="logo-current">
                  <img
                    src={files.logo(status.logoUpdatedAt)}
                    alt={t('Company logo', 'شعار الشركة')}
                    style={{ marginTop: 10, maxHeight: 60, maxWidth: 200, borderRadius: 8, border: '0.8px solid var(--border)' }}
                  />
                  {isOwner && (
                    <button type="button" className="secondary" disabled={logoBusy} onClick={removeLogo}>
                      <Bi en="Remove logo" ar="إزالة الشعار" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </fieldset>
      </div>
    </div>
  );
}
