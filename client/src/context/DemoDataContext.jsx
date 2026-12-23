import { createContext, useContext, useState } from 'react';
import { useAuth } from './AuthContext.jsx';

const DemoDataContext = createContext(null);

export const VAT_CATEGORIES = ['Standard 15%', 'Zero-rated 0%', 'Exempt'];
export const INVOICE_TYPES = ['Standard Tax Invoice', 'Simplified Tax Invoice', 'Credit Note', 'Debit Note'];
export const INVOICE_STATUSES = ['Draft', 'Issued', 'Paid', 'Cancelled'];

function vatRate(category) {
  if (category === 'Standard 15%') return 0.15;
  return 0;
}

let seq = 1000;
function nextId() {
  seq += 1;
  return seq;
}

const seedCustomers = [
  { id: nextId(), name: 'Al Manar Trading Co.', vatNumber: '310000000000003', city: 'Riyadh', address: 'Olaya St, Riyadh' },
  { id: nextId(), name: 'Gulf Steel Works LLC', vatNumber: '310000000000103', city: 'Dammam', address: 'Industrial City 2, Dammam' },
  { id: nextId(), name: 'Noor Retail Group', vatNumber: '310000000000203', city: 'Jeddah', address: 'Tahlia St, Jeddah' },
];

const seedItems = [
  { id: nextId(), name: 'Consulting services', nameAr: 'خدمات استشارية', category: 'Services', code: 'SRV-001', unit: 'Hour', price: 350, vatCategory: 'Standard 15%' },
  { id: nextId(), name: 'Laptop stand', nameAr: 'حامل حاسوب محمول', category: 'Goods', code: 'PRD-014', unit: 'Unit', price: 120, vatCategory: 'Standard 15%' },
  { id: nextId(), name: 'Export shipping fee', nameAr: 'رسوم شحن التصدير', category: 'Services', code: 'SRV-022', unit: 'Shipment', price: 500, vatCategory: 'Zero-rated 0%' },
];

function seedInvoices() {
  const today = new Date();
  const d = (daysAgo) => new Date(today.getTime() - daysAgo * 86400000).toISOString();
  return [
    { id: nextId(), number: 'INV-1001', customerName: 'Al Manar Trading Co.', type: 'Standard Tax Invoice', issueDate: d(2), status: 'Issued', amount: 4025, createdBy: 'seed' },
    { id: nextId(), number: 'INV-1002', customerName: 'Gulf Steel Works LLC', type: 'Simplified Tax Invoice', issueDate: d(10), status: 'Paid', amount: 690, createdBy: 'seed' },
    { id: nextId(), number: 'INV-1003', customerName: 'Noor Retail Group', type: 'Standard Tax Invoice', issueDate: d(18), status: 'Draft', amount: 1380, createdBy: 'seed' },
    { id: nextId(), number: 'INV-1004', customerName: 'Al Manar Trading Co.', type: 'Credit Note', issueDate: d(30), status: 'Issued', amount: -230, createdBy: 'seed' },
  ];
}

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

  const value = { customers, items, invoices, addCustomer, addItem, updateItem, addInvoice, vatRate };

  return <DemoDataContext.Provider value={value}>{children}</DemoDataContext.Provider>;
}

export function useDemoData() {
  const ctx = useContext(DemoDataContext);
  if (!ctx) throw new Error('useDemoData must be used within DemoDataProvider');
  return ctx;
}
