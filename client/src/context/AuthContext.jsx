import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client.js';
import { DEMO, DEMO_USER } from '../demo.js';

const AuthContext = createContext(null);

// Demo mode (see demo.js). The server still checks every API request, so nothing there is opened up.
export const PREVIEW_USER = DEMO ? DEMO_USER : null;

export function AuthProvider({ children }) {
  const [user, setUser] = useState(PREVIEW_USER);
  const [loading, setLoading] = useState(!PREVIEW_USER);

  const refresh = useCallback(async () => {
    if (PREVIEW_USER) return;
    try {
      const { user } = await api.me();
      setUser(user);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const logout = async () => {
    if (PREVIEW_USER) return; // nothing to sign out of in preview mode
    await api.logout();
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, setUser, loading, refresh, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
