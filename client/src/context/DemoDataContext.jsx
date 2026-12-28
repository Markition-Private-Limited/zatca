import { createContext, useContext, useState } from 'react';
import { useAuth } from './AuthContext.jsx';
import { DEMO_USER } from '../demo.js';
import { invoiceTotals, vatRate } from '../invoicing.js';

const DemoDataContext = createContext(null);

export const VAT_CATEGORIES = ['Standard 15%', 'Zero-rated 0%', 'Exempt'];
export const INVOICE_TYPES = ['Standard Tax Invoice', 'Simplified Tax Invoice', 'Credit Note', 'Debit Note'];
export const INVOICE_STATUSES = ['Draft', 'Issued', 'Paid', 'Cancelled'];

let seq = 1000;
function nextId() {
  seq += 1;
  return seq;
}

const seedCustomers = [
  {
    id: nextId(), type: 'B2B', name: 'Al Manar Trading Co.', nameAr: 'شركة المنار للتجارة', vatNumber: '310000000000003', idType: 'CRN', idNumber: '1010000001',
    email: 'accounts@almanar.example', phone: '+966 50 000 0001', buildingNumber: '2201', street: 'Olaya St', district: 'Al Olaya', city: 'Riyadh', postalCode: '12211',
  },
  {
    id: nextId(), type: 'B2B', name: 'Gulf Steel Works LLC', nameAr: 'شركة الخليج لأعمال الصلب', vatNumber: '310000000000103', idType: 'CRN', idNumber: '2050000002',
    email: 'finance@gulfsteel.example', phone: '+966 50 000 0002', buildingNumber: '3480', street: 'Street 57', district: 'Industrial City 2', city: 'Dammam', postalCode: '34326',
  },
  {
    id: nextId(), type: 'B2B', name: 'Noor Retail Group', nameAr: 'مجموعة نور للتجزئة', vatNumber: '310000000000203', idType: 'CRN', idNumber: '4030000003',
    email: 'billing@noorretail.example', phone: '+966 50 000 0003', buildingNumber: '7310', street: 'Tahlia St', district: 'Al Andalus', city: 'Jeddah', postalCode: '23326',
  },
  { id: nextId(), type: 'B2C', name: 'Sara Al Harbi', nameAr: 'سارة الحربي', phone: '+966 50 000 0004', city: 'Riyadh' },
];

const seedItems = [
  { id: nextId(), name: 'Consulting services', nameAr: 'خدمات استشارية', category: 'Services', code: 'SRV-001', unit: 'Hour', price: 350, vatCategory: 'Standard 15%' },
  { id: nextId(), name: 'Laptop stand', nameAr: 'حامل حاسوب محمول', category: 'Goods', code: 'PRD-014', unit: 'Unit', price: 120, vatCategory: 'Standard 15%' },
  { id: nextId(), name: 'Export shipping fee', nameAr: 'رسوم شحن التصدير', category: 'Services', code: 'SRV-022', unit: 'Shipment', price: 500, vatCategory: 'Zero-rated 0%', exemptionReasonCode: 'VATEX-SA-34-1' },
];

// Each invoice has its own copy of the customer, so editing or deleting a customer
// never changes an invoice that is already out.
function seedInvoices() {
  const [manar, gulf, noor] = seedCustomers;
  const [consulting, stand] = seedItems;
  const line = (item, qty, unitPrice = item.price) => ({ itemId: item.id, description: item.name, descriptionAr: item.nameAr, qty, unitPrice, discount: 0, vatCategory: item.vatCategory });

  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const daysAgo = (days) => new Date(now.getTime() - days * 86400000);
  // never before the 1st, so "this month" has figures on any day of the month
  const recent = (days) => new Date(Math.max(daysAgo(days), monthStart));

  return [
    { number: 'INV-1001', customer: manar, type: 'Standard Tax Invoice', date: recent(2), status: 'Issued', lines: [line(consulting, 10)] },
    { number: 'INV-1002', customer: gulf, type: 'Simplified Tax Invoice', date: recent(10), status: 'Paid', lines: [line(stand, 5)] },
    { number: 'INV-1003', customer: noor, type: 'Standard Tax Invoice', date: recent(18), status: 'Draft', lines: [line(stand, 10)] },
    { number: 'INV-1004', customer: manar, type: 'Credit Note', date: daysAgo(30), status: 'Issued', lines: [line(consulting, -1, 200)] },
  ].map(({ date, ...inv }) => ({
    ...inv,
    id: nextId(),
    issueDate: date.toISOString(),
    amount: invoiceTotals(inv.lines).total,
    createdBy: DEMO_USER.email,
  }));
}

const change = (id, changes) => (list) => list.map((record) => (record.id === id ? { ...record, ...changes } : record));

export function DemoDataProvider({ children }) {
  const { user } = useAuth();
  const [customers, setCustomers] = useState(seedCustomers);
  const [items, setItems] = useState(seedItems);
  const [invoices, setInvoices] = useState(seedInvoices);

  const addCustomer = (customer) => {
    const record = { id: nextId(), ...customer };
    setCustomers((prev) => [record, ...prev]);
    return record;
  };

  const updateCustomer = (id, changes) => {
    setCustomers(change(id, changes));
    // drafts aren't out yet, so they follow the change
    setInvoices((prev) =>
      prev.map((inv) =>
        inv.status === 'Draft' && inv.customer.id === id ? { ...inv, customer: { ...inv.customer, ...changes } } : inv
      )
    );
  };

  // a blank code gets the next free number, e.g. SRV-023
  const itemCode = (category, list) => {
    const highest = Math.max(0, ...list.map((i) => Number(i.code.match(/\d+$/)?.[0] || 0)));
    return `${category === 'Goods' ? 'PRD' : 'SRV'}-${String(highest + 1).padStart(3, '0')}`;
  };

  const addItem = (item) => {
    const record = { ...item, id: nextId(), code: item.code || itemCode(item.category, items) };
    setItems((prev) => [record, ...prev]);
    return record;
  };

  // the demo's stand-in for the server's delete: gone for good (the screens only offer it when no invoice uses the record)
  const removeCustomer = (id) => setCustomers((prev) => prev.filter((c) => c.id !== id));
  const removeItem = (id) => setItems((prev) => prev.filter((i) => i.id !== id));

  const updateItem = (id, changes) => {
    setItems((prev) =>
      prev.map((i) => (i.id === id ? { ...i, ...changes, code: changes.code === '' ? i.code : changes.code ?? i.code } : i))
    );
  };

  const addInvoice = (invoice) => {
    const record = {
      id: nextId(),
      number: `INV-${1000 + invoices.length + 1}`,
      createdBy: user?.email,
      ...invoice,
    };
    setInvoices((prev) => [record, ...prev]);
    return record;
  };

  const updateInvoice = (id, changes) => setInvoices(change(id, changes));

  const value = { customers, items, invoices, addCustomer, updateCustomer, removeCustomer, addItem, updateItem, removeItem, addInvoice, updateInvoice, vatRate };

  return <DemoDataContext.Provider value={value}>{children}</DemoDataContext.Provider>;
}

export function useDemoData() {
  const ctx = useContext(DemoDataContext);
  if (!ctx) throw new Error('useDemoData must be used within DemoDataProvider');
  return ctx;
}
