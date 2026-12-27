// How the screens get their customers and items: from the server, which keeps them saved for the company.
// The management screens use useCustomers() / useItems(); the invoice form picks through data/usePicker.js.
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';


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

// ------------------------------------------------------------------ the screens

// { status: 'loading' | 'error' | 'ready', error, records, reload, create(values), update(id, values), setActive(id, active), remove(id) }
// The ones that change something throw when it is refused; error.data.fields holds what is wrong with which field.
export const useCustomers = () => useRemoteRecords(CUSTOMER_CALLS);
export const useItems = () => useRemoteRecords(ITEM_CALLS);
