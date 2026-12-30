// Loads something from the server and says where it stands: { status: 'loading' | 'ready' | 'error', data, error, reload }.
// An answer that arrives after the screen has moved on (or the inputs changed) is ignored.
import { useCallback, useEffect, useRef, useState } from 'react';

export function useLoad(fetcher, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const latest = useRef(0);
  const fetchRef = useRef(fetcher);
  fetchRef.current = fetcher;

  // eslint-disable-next-line react-hooks/exhaustive-deps
  const run = useCallback(async (keepData) => {
    const mine = ++latest.current;
    setState((s) => ({ status: 'loading', data: keepData ? s.data : null, error: null }));
    try {
      const data = await fetchRef.current();
      if (mine === latest.current) setState({ status: 'ready', data, error: null });
    } catch (error) {
      if (mine === latest.current) setState({ status: 'error', data: null, error });
    }
  }, []);

  useEffect(() => {
    run(true);
    return () => {
      latest.current += 1;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ...state, reload: (keep) => run(keep === true) };
}

// a value that follows `value` after it has stopped changing for `ms`
export function useDebounced(value, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setV(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return v;
}
