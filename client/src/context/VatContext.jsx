import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from './AuthContext.jsx';

const VatContext = createContext(null);

// Loads the VAT information once the user is signed in: the standard rate (one platform setting,
// read-only for companies) and ZATCA's exemption reasons. Everything on screen takes the rate from here.
export function VatProvider({ children }) {
  const { user } = useAuth();
  const signedIn = Boolean(user);
  const [state, setState] = useState({ status: 'loading', vat: null, error: null });

  const load = useCallback(async () => {
    setState((s) => ({ ...s, status: 'loading', error: null }));
    try {
      const vat = await api.getVat();
      setState({ status: 'ready', vat, error: null });
    } catch (error) {
      setState({ status: 'error', vat: null, error });
    }
  }, []);

  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  return <VatContext.Provider value={{ ...state, reload: load }}>{children}</VatContext.Provider>;
}

export function useVat() {
  const ctx = useContext(VatContext);
  if (!ctx) throw new Error('useVat must be used within VatProvider');
  return ctx;
}
