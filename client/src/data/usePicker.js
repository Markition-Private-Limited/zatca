// A searchable list of saved customers or items for the invoice form: { status, records, error, search, retry }.
// The records are the server's own, so a screen reads nameEn, unitPrice, vatCategory and the rest as they were saved.
import { useEffect, useState } from 'react';

export function usePicker(fetchPage, many, scope) {
  const [query, setQuery] = useState('');
  const [tries, setTries] = useState(0);
  const [state, setState] = useState({ status: 'loading', records: [], error: null });

  useEffect(() => {
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const data = await fetchPage(query);
        if (!stale) setState({ status: 'ready', records: data[many], error: null });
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
