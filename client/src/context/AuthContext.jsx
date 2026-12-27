import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

// development mode (npm run dev) only: which role to sign in as, and whether someone signed out on purpose
export const DEV_ROLE_KEY = 'devRole';
export const DEV_SIGNED_OUT_KEY = 'devSignedOut';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [dev, setDev] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const { user } = await api.me();
      setUser(user);
    } catch {
      setUser(null);
    }
    // Is this local development mode? The server says so only then; in a deployed app this is always "no".
    try {
      const status = await api.devStatus();
      setDev(Boolean(status.enabled));
      if (status.enabled) {
        // signed out: sign in as the last role used, unless the person signed out on purpose
        const signedIn = await api.me().then(() => true, () => false);
        if (!signedIn && !sessionStorage.getItem(DEV_SIGNED_OUT_KEY)) {
          const { user } = await api.devLogin(localStorage.getItem(DEV_ROLE_KEY) || 'owner');
          setUser(user);
        }
      }
    } catch {
      setDev(false);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = async () => {
    await api.logout();
    if (dev) sessionStorage.setItem(DEV_SIGNED_OUT_KEY, '1');
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, refresh, logout, dev }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
