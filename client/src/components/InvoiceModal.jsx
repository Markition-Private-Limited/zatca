import { useMemo, useState } from 'react';
import Modal from './Modal.jsx';
import { useDemoData, VAT_CATEGORIES, INVOICE_TYPES } from '../context/DemoDataContext.jsx';

function emptyLine() {
  return { id: Math.random(), description: '', qty: 1, unitPrice: 0, discountPct: 0, vatCategory: 'Standard 15%' };
}

function vatRateFor(category) {
  return category === 'Standard 15%' ? 0.15 : 0;
}

export default function InvoiceModal({ onClose }) {
  const { customers, addInvoice, addCustomer } = useDemoData();
  const [invoiceType, setInvoiceType] = useState(INVOICE_TYPES[0]);
  const [customerId, setCustomerId] = useState('');
  const [buyer, setBuyer] = useState({ name: '', vatNumber: '', address: '' });
  const [lines, setLines] = useState([emptyLine()]);
  const [saving, setSaving] = useState(false);

  const onPickCustomer = (id) => {
    setCustomerId(id);
    const c = customers.find((x) => String(x.id) === id);
    if (c) setBuyer({ name: c.name, vatNumber: c.vatNumber, address: c.address });
  };

  const updateLine = (id, field, value) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, [field]: value } : l)));
  };

  const removeLine = (id) => setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.id !== id) : prev));

  const totals = useMemo(() => {
    let subtotal = 0;
    let vat = 0;
    for (const l of lines) {
      const gross = Number(l.qty || 0) * Number(l.unitPrice || 0);
      const net = gross * (1 - Number(l.discountPct || 0) / 100);
      subtotal += net;
      vat += net * vatRateFor(l.vatCategory);
    }
    return { subtotal, vat, total: subtotal + vat };
  }, [lines]);

  const save = (status) => {
    setSaving(true);
    addInvoice({
      type: invoiceType,
      customerName: buyer.name || 'Walk-in customer',
      issueDate: new Date().toISOString(),
      status,
      amount: Number(totals.total.toFixed(2)),
    });
    setSaving(false);
    onClose();
  };

  return (
    <Modal title="New invoice" subtitle="Demo form — totals shown here are not final or authoritative." onClose={onClose} wide>
      <div className="row">
        <div>
          <label>Invoice type</label>
          <select value={invoiceType} onChange={(e) => setInvoiceType(e.target.value)}>
            {INVOICE_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label>Saved customer</label>
          <select value={customerId} onChange={(e) => onPickCustomer(e.target.value)}>
            <option value="">— Select a saved customer —</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <h3 style={{ marginTop: 22 }}>Buyer details</h3>
      <div className="row">
        <div>
          <label>Buyer name</label>
          <input value={buyer.name} onChange={(e) => setBuyer({ ...buyer, name: e.target.value })} />
        </div>
        <div>
          <label>Buyer VAT number</label>
          <input value={buyer.vatNumber} onChange={(e) => setBuyer({ ...buyer, vatNumber: e.target.value })} />
        </div>
      </div>
      <label>Buyer address</label>
      <input value={buyer.address} onChange={(e) => setBuyer({ ...buyer, address: e.target.value })} />

      <h3 style={{ marginTop: 22 }}>Line items</h3>
      <div className="line-items">
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th style={{ width: 70 }}>Qty</th>
              <th style={{ width: 100 }}>Unit price</th>
              <th style={{ width: 90 }}>Disc. %</th>
              <th style={{ width: 150 }}>VAT category</th>
              <th style={{ width: 30 }}></th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <input value={l.description} onChange={(e) => updateLine(l.id, 'description', e.target.value)} />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    value={l.qty}
                    onChange={(e) => updateLine(l.id, 'qty', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={l.unitPrice}
                    onChange={(e) => updateLine(l.id, 'unitPrice', e.target.value)}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={l.discountPct}
                    onChange={(e) => updateLine(l.id, 'discountPct', e.target.value)}
                  />
                </td>
                <td>
                  <select value={l.vatCategory} onChange={(e) => updateLine(l.id, 'vatCategory', e.target.value)}>
                    {VAT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <span className="link" onClick={() => removeLine(l.id)}>
                    ×
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="secondary" style={{ marginTop: 10 }} onClick={() => setLines((prev) => [...prev, emptyLine()])}>
        + Add line
      </button>

      <div className="totals-box">
        <div className="totals-row">
          <span>Subtotal</span>
          <span>{totals.subtotal.toFixed(2)} SAR</span>
        </div>
        <div className="totals-row">
          <span>VAT</span>
          <span>{totals.vat.toFixed(2)} SAR</span>
        </div>
        <div className="totals-row grand">
          <span>Total</span>
          <span>{totals.total.toFixed(2)} SAR</span>
        </div>
        <p className="disclaimer">Demo calculation only — not a final or ZATCA-authoritative amount.</p>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
        <button className="secondary" disabled={saving} onClick={() => save('Draft')}>
          Save draft
        </button>
        <button disabled={saving} onClick={() => save('Issued')}>
          Issue invoice
        </button>
      </div>
    </Modal>
  );
}
