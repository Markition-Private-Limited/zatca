// How the screens get their customers and items.
//
// Signed-in accounts: from the server, which keeps them saved for the company.
// The demo site (DEMO in demo.js, no server): from the sample data in DemoDataContext.
//
// Both give the screens the same thing, shaped like the server's answers, so a screen does not care which it is.
// The management screens use useCustomers() / useItems(); the invoice form uses the two pickers.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { DEMO } from '../demo.js';
import { DEMO_VAT } from '../demoVat.js';
import { useDemoData } from '../context/DemoDataContext.jsx';
import { invalid, validateCustomer, validateItem } from './demoValidation.js';

// the names the invoice pages (still on demo data) give the three VAT categories
const INVOICE_VAT = { standard: 'Standard 15%', zero_rated: 'Zero-rated 0%', exempt: 'Exempt' };
const VAT_OF_INVOICE = Object.fromEntries(Object.entries(INVOICE_VAT).map(([key, name]) => [name, key]));

// ------------------------------------------------------------------ from the server

const CUSTOMER_CALLS = {
  one: 'customer',
  many: 'customers',
  list: () => api.listCustomers(),
  create: (values) => api.createCustomer(values),
  update: (id, values) => api.updateCustomer(id, values),
  activate: (id, active) => (active ? api.reactivateCustomer(id) : api.deactivateCustomer(id)),
  remove: (id) => api.deleteCustomer(id),
};
const ITEM_CALLS = {
  one: 'item',
  many: 'items',
  list: () => api.listItems(),
  create: (values) => api.createItem(values),
  update: (id, values) => api.updateItem(id, values),
  activate: (id, active) => (active ? api.reactivateItem(id) : api.deactivateItem(id)),
  remove: (id) => api.deleteItem(id),
};

function useRemoteRecords(calls) {
  const [state, setState] = useState({ status: 'loading', records: [], error: null });
  const latest = useRef(0);

  const load = useCallback(async () => {
    const mine = ++latest.current;
    setState({ status: 'loading', records: [], error: null });
    try {
      const data = await calls.list();
      if (mine === latest.current) setState({ status: 'ready', records: data[calls.many], error: null });
    } catch (error) {
      if (mine === latest.current) setState({ status: 'error', records: [], error });
    }
  }, [calls]);

  useEffect(() => {
    load();
    return () => {
      latest.current += 1; // an answer that arrives after the screen has gone is ignored
    };
  }, [load]);

  const put = (record) =>
    setState((s) => ({
      ...s,
      records: s.records.some((r) => r.id === record.id) ? s.records.map((r) => (r.id === record.id ? record : r)) : [record, ...s.records],
    }));
  const saved = async (request) => {
    const record = (await request)[calls.one];
    put(record);
    return record;
  };

  return {
    ...state,
    reload: load,
    create: (values) => saved(calls.create(values)),
    update: (id, values) => saved(calls.update(id, values)),
    setActive: (id, active) => saved(calls.activate(id, active)),
    remove: async (id) => {
      await calls.remove(id);
      setState((s) => ({ ...s, records: s.records.filter((r) => r.id !== id) }));
    },
  };
}

// ------------------------------------------------------------------ the demo's sample data

const usedError = (what) =>
  Object.assign(new Error(`This ${what} is already used on an invoice, so it can only be deactivated.`), { status: 409, data: {} });

const customerFromDemo = (c, inUse) => ({
  id: c.id,
  type: c.type === 'B2B' ? 'business' : 'individual',
  nameEn: c.name,
  nameAr: c.nameAr || '',
  vatNumber: c.vatNumber || '',
  idType: c.idType || '',
  idNumber: c.idNumber || '',
  buildingNumber: c.buildingNumber || '',
  streetName: c.street || '',
  district: c.district || '',
  city: c.city || '',
  postalCode: c.postalCode || '',
  additionalNumber: c.additionalNumber || '',
  phone: c.phone || '',
  email: c.email || '',
  isActive: !c.deleted,
  inUse,
});
const customerToDemo = (v) => ({
  type: v.type === 'business' ? 'B2B' : 'B2C',
  name: v.nameEn || v.nameAr,
  nameAr: v.nameAr,
  vatNumber: v.vatNumber,
  idType: v.idType,
  idNumber: v.idNumber,
  buildingNumber: v.buildingNumber,
  street: v.streetName,
  district: v.district,
  city: v.city,
  postalCode: v.postalCode,
  additionalNumber: v.additionalNumber,
  phone: v.phone,
  email: v.email,
});

const itemFromDemo = (i, inUse) => ({
  id: i.id,
  nameEn: i.name,
  nameAr: i.nameAr || '',
  description: i.description || '',
  category: i.category,
  code: i.code,
  unit: i.unit || '',
  unitPrice: i.price,
  vatCategory: VAT_OF_INVOICE[i.vatCategory],
  exemptionReasonCode: i.exemptionReasonCode || '',
  isActive: !i.deleted,
  inUse,
});
const itemToDemo = (v) => ({
  name: v.nameEn || v.nameAr,
  nameAr: v.nameAr,
  description: v.description,
  category: v.category,
  code: v.code,
  unit: v.unit,
  price: Number(v.unitPrice),
  vatCategory: INVOICE_VAT[v.vatCategory],
  exemptionReasonCode: v.vatCategory === 'standard' ? '' : v.exemptionReasonCode,
});

function useDemoCustomers() {
  const { customers, invoices, addCustomer, updateCustomer, removeCustomer } = useDemoData();
  const used = new Set(invoices.map((inv) => inv.customer.id));
  const records = customers.map((c) => customerFromDemo(c, used.has(c.id)));
  return {
    status: 'ready',
    error: null,
    records,
    reload: () => {},
    create: async (values) => {
      const fields = validateCustomer(values);
      if (Object.keys(fields).length) throw invalid(fields);
      return customerFromDemo(addCustomer(customerToDemo(values)), false);
    },
    update: async (id, values) => {
      const fields = validateCustomer(values);
      if (Object.keys(fields).length) throw invalid(fields);
      updateCustomer(id, customerToDemo(values));
    },
    setActive: async (id, active) => updateCustomer(id, { deleted: !active }),
    remove: async (id) => {
      if (used.has(id)) throw usedError('customer');
      removeCustomer(id);
    },
  };
}

function useDemoItems() {
  const { items, invoices, addItem, updateItem, removeItem } = useDemoData();
  const used = new Set(invoices.flatMap((inv) => inv.lines.map((l) => l.itemId)));
  const records = items.map((i) => itemFromDemo(i, used.has(i.id)));
  return {
    status: 'ready',
    error: null,
    records,
    reload: () => {},
    create: async (values) => {
      const fields = validateItem(values, items);
      if (Object.keys(fields).length) throw invalid(fields);
      return itemFromDemo(addItem(itemToDemo(values)), false);
    },
    update: async (id, values) => {
      const fields = validateItem(values, items.filter((i) => i.id !== id));
      if (!values.code?.trim()) fields.code = 'Enter an item code.';
      if (Object.keys(fields).length) throw invalid(fields);
      updateItem(id, itemToDemo(values));
    },
    setActive: async (id, active) => updateItem(id, { deleted: !active }),
    remove: async (id) => {
      if (used.has(id)) throw usedError('item');
      removeItem(id);
    },
  };
}

// ------------------------------------------------------------------ the screens

// { status: 'loading' | 'error' | 'ready', error, records, reload, create(values), update(id, values), setActive(id, active), remove(id) }
// The ones that change something throw when it is refused; error.data.fields holds what is wrong with which field.
export const useCustomers = () => (DEMO ? useDemoCustomers() : useRemoteRecords(CUSTOMER_CALLS)); // eslint-disable-line react-hooks/rules-of-hooks
export const useItems = () => (DEMO ? useDemoItems() : useRemoteRecords(ITEM_CALLS)); // eslint-disable-line react-hooks/rules-of-hooks

// ------------------------------------------------------------------ the invoice form's pickers
// Only active records, searchable, and shaped the way the invoice pages (still on demo data) already read them.

const customerForInvoice = (r) => ({
  id: r.id,
  type: r.type === 'business' ? 'B2B' : 'B2C',
  name: r.nameEn || r.nameAr,
  nameAr: r.nameAr,
  vatNumber: r.vatNumber,
  idType: r.idType,
  idNumber: r.idNumber,
  buildingNumber: r.buildingNumber,
  street: r.streetName,
  district: r.district,
  city: r.city,
  postalCode: r.postalCode,
  additionalNumber: r.additionalNumber,
});
const itemForInvoice = (r) => ({
  id: r.id,
  name: r.nameEn || r.nameAr,
  nameAr: r.nameAr,
  code: r.code,
  unit: r.unit,
  price: r.unitPrice,
  vatCategory: INVOICE_VAT[r.vatCategory],
  exemptionReasonCode: r.exemptionReasonCode,
});

function useRemotePicker(fetchPage, many, adapt, scope) {
  const [query, setQuery] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState({ status: 'loading', records: [], error: null });

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const data = await fetchPage(query);
        if (!stale) setState({ status: 'ready', records: data[many].map(adapt), error: null });
      } catch (error) {
        if (!stale) setState({ status: 'error', records: [], error });
      }
    }, query ? 250 : 0); // while someone is typing, wait for a pause
    return () => {
      stale = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, tries, scope]);

  return { ...state, search: setQuery, retry: () => setTries((n) => n + 1) };
}

function useDemoPicker(kind, type) {
  const { customers, items } = useDemoData();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();
  const all = kind === 'customers' ? customers.filter((c) => c.type === (type === 'individual' ? 'B2C' : 'B2B')) : items;
  const records = all.filter((r) => !r.deleted && (!q || [r.name, r.nameAr, r.vatNumber, r.code].join(' ').toLowerCase().includes(q)));
  return { status: 'ready', error: null, records, search: setQuery, retry: () => {} };
}

// type: 'business' or 'individual'
export const useCustomerPicker = (type) =>
  // eslint-disable-next-line react-hooks/rules-of-hooks
  DEMO ? useDemoPicker('customers', type) : useRemotePicker((q) => api.pickCustomers(q, type), 'customers', customerForInvoice, type);
export const useItemPicker = () =>
  // eslint-disable-next-line react-hooks/rules-of-hooks
  DEMO ? useDemoPicker('items') : useRemotePicker((q) => api.pickItems(q), 'items', itemForInvoice, '');

