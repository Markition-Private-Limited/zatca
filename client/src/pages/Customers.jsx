import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { isViewer } from '../access.js';
import Modal from '../components/Modal.jsx';
import { IconPlus } from '../components/icons.jsx';

function AddCustomerModal({ onClose, onAdd }) {
  const [form, setForm] = useState({ name: '', vatNumber: '', city: '', address: '' });
  return (
    <Modal title="Add customer" onClose={onClose}>
      <label>Customer name</label>
      <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <label>VAT number</label>
      <input value={form.vatNumber} onChange={(e) => setForm({ ...form, vatNumber: e.target.value })} />
      <label>City</label>
      <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      <label>Address</label>
      <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
      <button
        onClick={() => {
          onAdd(form);
          onClose();
        }}
        disabled={!form.name}
      >
        Add customer
      </button>
    </Modal>
  );
}

// "Olaya St, Riyadh · VAT 3..." without repeating the city or showing empty parts
const details = (c) => {
  const place = c.city && !c.address?.includes(c.city) ? [c.address, c.city] : [c.address];
  return [place.filter(Boolean).join(', '), c.vatNumber && `VAT ${c.vatNumber}`].filter(Boolean).join(' · ');
};

export default function Customers() {
  const { user } = useAuth();
  const { customers, addCustomer } = useDemoData();
  const navigate = useNavigate();
  const [showAdd, setShowAdd] = useState(false);
  const readOnly = isViewer(user.role);

  return (
    <div className="content wide-content">
      <div className="invoices-header">
        <h1 className="page-title">Customers</h1>
        <p className="page-subtitle">Manage the buyers you invoice regularly.</p>
      </div>

      {readOnly && <div className="readonly-banner">You have read-only access to customers.</div>}

      <section className="card list-card">
        <div className="list-head">
          <h2>
            {customers.length} active {customers.length === 1 ? 'customer' : 'customers'}
          </h2>
          <div className="dash-actions">
            <button type="button" className="new-invoice" disabled={readOnly} onClick={() => setShowAdd(true)}>
              <IconPlus /> Add customer
            </button>
          </div>
        </div>
        <ul className="list-rows">
          {customers.map((c) => (
            <li key={c.id}>
              <div>
                <p className="list-name">{c.name}</p>
                <p className="list-detail">{details(c)}</p>
              </div>
              <button
                type="button"
                className="list-action"
                onClick={() => navigate(`/invoices?q=${encodeURIComponent(c.name)}`)}
              >
                Invoice history
              </button>
            </li>
          ))}
        </ul>
      </section>
      <p className="prototype-note">Sample data and changes are only kept for this session.</p>

      {showAdd && <AddCustomerModal onClose={() => setShowAdd(false)} onAdd={addCustomer} />}
    </div>
  );
}
