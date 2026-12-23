import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext.jsx';
import { DemoDataProvider } from './context/DemoDataContext.jsx';
import AppShell from './components/AppShell.jsx';
import { canAccessRoute } from './access.js';

import Signup from './pages/Signup.jsx';
import Login from './pages/Login.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import AcceptInvite from './pages/AcceptInvite.jsx';
import CompanySetup from './pages/CompanySetup.jsx';
import Team from './pages/Team.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Invoices from './pages/Invoices.jsx';
import Customers from './pages/Customers.jsx';
import Items from './pages/Items.jsx';
import Reports from './pages/Reports.jsx';
import ZatcaSettings from './pages/ZatcaSettings.jsx';

function RequireAuth({ children, breadcrumb }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;

  // Defense in depth: block direct-URL access to screens a role isn't allowed to reach,
  // even though the sidebar already hides them (Module 1's rule: no role reaches a
  // screen it shouldn't just because the link isn't shown).
  if (!canAccessRoute(user.role, location.pathname)) {
    return <Navigate to="/" replace />;
  }

  return <AppShell breadcrumb={breadcrumb}>{children}</AppShell>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />
      <Route path="/accept-invite" element={<AcceptInvite />} />

      <Route
        path="/"
        element={
          <RequireAuth breadcrumb="Dashboard">
            <Dashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/invoices"
        element={
          <RequireAuth breadcrumb="Invoices">
            <Invoices />
          </RequireAuth>
        }
      />
      <Route
        path="/customers"
        element={
          <RequireAuth breadcrumb="Customers">
            <Customers />
          </RequireAuth>
        }
      />
      <Route
        path="/items"
        element={
          <RequireAuth breadcrumb="Items & services">
            <Items />
          </RequireAuth>
        }
      />
      <Route
        path="/reports"
        element={
          <RequireAuth breadcrumb="Reports">
            <Reports />
          </RequireAuth>
        }
      />
      <Route
        path="/zatca-settings"
        element={
          <RequireAuth breadcrumb="ZATCA settings">
            <ZatcaSettings />
          </RequireAuth>
        }
      />
      <Route
        path="/company-setup"
        element={
          <RequireAuth breadcrumb="Company settings">
            <CompanySetup />
          </RequireAuth>
        }
      />
      <Route
        path="/team"
        element={
          <RequireAuth breadcrumb="Team & roles">
            <Team />
          </RequireAuth>
        }
      />
    </Routes>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <DemoDataProvider>
        <BrowserRouter>
          <AppRoutes />
        </BrowserRouter>
      </DemoDataProvider>
    </AuthProvider>
  );
}
