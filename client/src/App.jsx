import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth, PREVIEW_USER } from './context/AuthContext.jsx';
import { DemoDataProvider } from './context/DemoDataContext.jsx';
import { VatProvider } from './context/VatContext.jsx';
import AppShell from './components/AppShell.jsx';
import { ToastProvider } from './components/Toast.jsx';
import LanguagePicker from './components/LanguagePicker.jsx';
import { LanguageProvider } from './context/LanguageContext.jsx';
import { canAccessRoute } from './access.js';
import { DEMO } from './demo.js';

// The deployed demo (no server) keeps its sample-data screens. Signed-in accounts get the screens that use real data.
const Dashboard = DEMO ? DemoDashboard : RealDashboard;
const Invoices = DEMO ? DemoInvoices : RealInvoices;
const NewInvoice = DEMO ? DemoNewInvoice : RealNewInvoice;
const InvoiceDetails = DEMO ? DemoInvoiceDetails : RealInvoiceDetails;
const Reports = DEMO ? DemoReports : RealReports;

import Signup from './pages/Signup.jsx';
import Login from './pages/Login.jsx';
import ForgotPassword from './pages/ForgotPassword.jsx';
import ResetPassword from './pages/ResetPassword.jsx';
import AcceptInvite from './pages/AcceptInvite.jsx';
import CompanySetup from './pages/CompanySetup.jsx';
import Team from './pages/Team.jsx';
import DemoDashboard from './pages/Dashboard.jsx';
import DemoInvoices from './pages/Invoices.jsx';
import DemoNewInvoice from './pages/NewInvoice.jsx';
import DemoInvoiceDetails from './pages/InvoiceDetails.jsx';
import RealDashboard from './pages/real/Dashboard.jsx';
import RealInvoices from './pages/real/Invoices.jsx';
import RealNewInvoice from './pages/real/NewInvoice.jsx';
import RealInvoiceDetails from './pages/real/InvoiceDetails.jsx';
import RealReports from './pages/real/Reports.jsx';
import Customers from './pages/Customers.jsx';
import Items from './pages/Items.jsx';
import DemoReports from './pages/Reports.jsx';
import ZatcaSettings from './pages/ZatcaSettings.jsx';

// en and ar name the page in the top bar
function RequireAuth({ children, en, ar }) {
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

  return <AppShell en={en} ar={ar}>{children}</AppShell>;
}

// In demo mode the sign-in pages go straight to the dashboard.
const signedOut = (page) => (PREVIEW_USER ? (
  <Navigate to="/" replace />
) : (
  <>
    <div className="auth-lang"><LanguagePicker /></div>
    {page}
  </>
));

function AppRoutes() {
  return (
    <Routes>
      <Route path="/signup" element={signedOut(<Signup />)} />
      <Route path="/login" element={signedOut(<Login />)} />
      <Route path="/forgot-password" element={signedOut(<ForgotPassword />)} />
      <Route path="/reset-password" element={signedOut(<ResetPassword />)} />
      <Route path="/accept-invite" element={signedOut(<AcceptInvite />)} />

      <Route
        path="/"
        element={
          <RequireAuth en="Dashboard" ar="لوحة التحكم">
            <Dashboard />
          </RequireAuth>
        }
      />
      <Route
        path="/invoices"
        element={
          <RequireAuth en="Invoices" ar="الفواتير">
            <Invoices />
          </RequireAuth>
        }
      />
      <Route
        path="/invoices/new"
        element={
          <RequireAuth en="New invoice" ar="فاتورة جديدة">
            <NewInvoice />
          </RequireAuth>
        }
      />
      <Route
        path="/invoices/:id/edit"
        element={
          <RequireAuth en="Edit draft" ar="تعديل المسودة">
            <NewInvoice />
          </RequireAuth>
        }
      />
      <Route
        path="/invoices/:id"
        element={
          <RequireAuth en="Invoice details" ar="تفاصيل الفاتورة">
            <InvoiceDetails />
          </RequireAuth>
        }
      />
      <Route
        path="/customers"
        element={
          <RequireAuth en="Customers" ar="العملاء">
            <Customers />
          </RequireAuth>
        }
      />
      <Route
        path="/items"
        element={
          <RequireAuth en="Items & services" ar="الأصناف والخدمات">
            <Items />
          </RequireAuth>
        }
      />
      <Route
        path="/reports"
        element={
          <RequireAuth en="Reports" ar="التقارير">
            <Reports />
          </RequireAuth>
        }
      />
      <Route
        path="/zatca-settings"
        element={
          <RequireAuth en="ZATCA settings" ar="إعدادات الزكاة والضريبة">
            <ZatcaSettings />
          </RequireAuth>
        }
      />
      <Route
        path="/company-setup"
        element={
          <RequireAuth en="Company settings" ar="إعدادات الشركة">
            <CompanySetup />
          </RequireAuth>
        }
      />
      <Route
        path="/team"
        element={
          <RequireAuth en="Team & roles" ar="الفريق والأدوار">
            <Team />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <LanguageProvider>
    <AuthProvider>
      <VatProvider>
      <DemoDataProvider>
        <ToastProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ToastProvider>
      </DemoDataProvider>
      </VatProvider>
    </AuthProvider>
    </LanguageProvider>
  );
}
