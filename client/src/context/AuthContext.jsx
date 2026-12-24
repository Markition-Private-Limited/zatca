import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api } from '../api/client.js';

const AuthContext = createContext(null);

// Local preview only: VITE_SKIP_AUTH=true in client/.env.local signs you in as a sample owner
// without the backend. import.meta.env.DEV is false in production builds, so it can't ship.
// The server still checks every API request, so nothing on the backend is opened up.
export const PREVIEW_USER =
  import.meta.env.DEV && import.meta.env.VITE_SKIP_AUTH === 'true'
    ? {
        email: 'admin@zatca-demo.local',
        role: 'owner',
        company: { legalNameEn: 'Al Manar Demo Trading', isProfileComplete: true, isTrialActive: true },
      }
    : null;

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
