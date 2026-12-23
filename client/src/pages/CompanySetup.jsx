import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isViewer } from '../access.js';

const LAYOUT_OPTIONS = ['Standard', 'Compact', 'Branded'];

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
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  // Logo + invoice layout preference are UI stubs only (not persisted to the server yet).
  const [logoPreview, setLogoPreview] = useState(null);
  const [layout, setLayout] = useState(LAYOUT_OPTIONS[0]);

  const onLogoChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setLogoPreview(reader.result);
    reader.readAsDataURL(file);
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
    setSuccess('');
    setLoading(true);
    try {
      const { company } = await api.updateCompany(form);
      setStatus(company);
      setSuccess('Company profile saved.');
    } catch (err) {
      setError(err.data?.error || err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="content">
      <div className="eyebrow">Settings</div>
      <h1 className="page-title">Company settings</h1>
      <p className="page-subtitle">
        Manage your seller information and VAT identity. These details appear on every invoice and must
        be complete before any invoice can be issued.
        {status && (
          <>
            {' '}
            <span className="badge" style={!status.isProfileComplete ? { background: '#fdecea', color: '#b3261e' } : undefined}>
              {status.isProfileComplete ? 'complete' : 'incomplete'}
            </span>
          </>
        )}
      </p>

      {readOnly && <div className="readonly-banner">You have read-only access to company settings.</div>}

      <div className="card">
        <h3>Legal identity</h3>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
          Your registered legal name in both languages.
        </p>
        <form onSubmit={onSubmit}>
        <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0 }}>
          <div className="row">
            <div>
              <label>Legal name (English)</label>
              <input name="legalNameEn" value={form.legalNameEn} onChange={onField} required />
            </div>
            <div>
              <label>Legal name (Arabic)</label>
              <input name="legalNameAr" value={form.legalNameAr} onChange={onField} required dir="rtl" />
            </div>
          </div>

          <div className="row">
            <div>
              <label>VAT number</label>
              <input name="vatNumber" value={form.vatNumber} onChange={onField} required pattern="3\d{13}3" />
              <p style={{ fontSize: 12, color: 'var(--text-faint)', marginTop: 6 }}>
                Exactly 15 digits, starting and ending with 3.
              </p>
            </div>
            <div>
              <label>CR number</label>
              <input name="crNumber" value={form.crNumber} onChange={onField} required />
            </div>
          </div>

          <h3 style={{ marginTop: 28 }}>National address</h3>
          <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
            Your registered business address for invoicing.
          </p>

          <div className="row">
            <div>
              <label>Building number</label>
              <input name="buildingNumber" value={form.address.buildingNumber} onChange={onAddressField} required />
            </div>
            <div>
              <label>Street name</label>
              <input name="streetName" value={form.address.streetName} onChange={onAddressField} required />
            </div>
          </div>
          <div className="row">
            <div>
              <label>District</label>
              <input name="district" value={form.address.district} onChange={onAddressField} required />
            </div>
            <div>
              <label>City</label>
              <input name="city" value={form.address.city} onChange={onAddressField} required />
            </div>
          </div>
          <div className="row">
            <div>
              <label>Postal code</label>
              <input name="postalCode" value={form.address.postalCode} onChange={onAddressField} required />
            </div>
            <div>
              <label>Additional number</label>
              <input name="additionalNumber" value={form.address.additionalNumber} onChange={onAddressField} required />
            </div>
          </div>

          {error && <div className="error">{error}</div>}
          {success && <div className="success">{success}</div>}

          <button type="submit" disabled={loading}>
            {loading ? 'Saving...' : 'Save settings'}
          </button>
        </fieldset>
        </form>
      </div>

      <div className="card">
        <h3>Branding &amp; invoice layout</h3>
        <p style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 0, marginBottom: 4 }}>
          Preview only — logo and layout preference aren't saved yet.
        </p>
        <fieldset disabled={readOnly} style={{ border: 'none', margin: 0, padding: 0 }}>
          <div className="row">
            <div>
              <label>Company logo</label>
              <input type="file" accept="image/*" onChange={onLogoChange} />
              {logoPreview && (
                <img
                  src={logoPreview}
                  alt="Logo preview"
                  style={{ marginTop: 10, maxHeight: 60, borderRadius: 8, border: '0.8px solid var(--border)' }}
                />
              )}
            </div>
            <div>
              <label>Invoice layout preference</label>
              <select value={layout} onChange={(e) => setLayout(e.target.value)}>
                {LAYOUT_OPTIONS.map((l) => (
                  <option key={l} value={l}>
                    {l}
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
