import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';
import { setStandardRate } from '../invoicing.js';
import { DEMO } from '../demo.js';
import { DEMO_VAT } from '../demoVat.js';

const VatContext = createContext(null);

// Loads the VAT information once the user is signed in: the standard rate (one platform setting,
// read-only for companies) and ZATCA's exemption reasons. Everything on screen takes the rate from here.
export function VatProvider({ children }) {
  const { user } = useAuth();
  const signedIn = Boolean(user);
  // the demo site has no server to wait for
  const [state, setState] = useState(DEMO ? { status: 'ready', vat: DEMO_VAT, error: null } : { status: 'loading', vat: null, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const vat = await api.getVat();
      setStandardRate(vat.standardRate);
      setState({ status: 'ready', vat, error: null });
    } catch (error) {
      setState({ status: 'error', vat: null, error });
    }
  }, []);

  useEffect(() => {
    if (signedIn && !DEMO) load();
  }, [signedIn, load]);

  return <VatContext.Provider value={{ ...state, reload: load }}>{children}</VatContext.Provider>;
}

export function useVat() {
  const ctx = useContext(VatContext);
  if (!ctx) throw new Error('useVat must be used within VatProvider');
  return ctx;
}
