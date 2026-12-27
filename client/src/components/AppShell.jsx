import { useText } from '../context/LanguageContext.jsx';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { NAV_SECTIONS } from '../access.js';
import { useLang } from '../context/LanguageContext.jsx';
import { cascadeIn, moveHighlight } from '../pageMotion.js';
import { Bi, BiLines, ROLE_LABELS } from './Bilingual.jsx';
import LanguagePicker from './LanguagePicker.jsx';
import DevSwitcher from './DevSwitcher.jsx';
import {
  IconDashboard,
  IconInvoices,
  IconCustomers,
  IconItems,
  IconReports,
  IconShield,
  IconGear,
  IconTeam,
  IconHelp,
  IconBell,
  IconMenu,
} from './icons.jsx';

const ICONS = {
  dashboard: IconDashboard,
  invoices: IconInvoices,
  customers: IconCustomers,
  items: IconItems,
  reports: IconReports,
  shield: IconShield,
  gear: IconGear,
  team: IconTeam,
};

function initials(name) {
  if (!name) return '?';
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export default function AppShell({ children, en, ar }) {
  const t = useText();
  const { user, logout } = useAuth();
  const location = useLocation();
  const { lang } = useLang();
  const [menuOpen, setMenuOpen] = useState(false); // slide-out menu on small screens

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false);
    // freeze the page behind the menu, and close it if the window grows to desktop size
    const root = document.documentElement;
    root.style.overflow = 'hidden';
    const desktop = window.matchMedia('(min-width: 901px)');
    const onResize = () => desktop.matches && setMenuOpen(false);
    document.addEventListener('keydown', onKey);
    desktop.addEventListener('change', onResize);
    return () => {
      root.style.overflow = '';
      document.removeEventListener('keydown', onKey);
      desktop.removeEventListener('change', onResize);
    };
  }, [menuOpen]);

  const navRef = useRef(null);
  const mainRef = useRef(null);
  const shownPath = useRef(location.pathname);
  const navigationType = useNavigationType();

  useLayoutEffect(() => {
    const switched = shownPath.current !== location.pathname;
    shownPath.current = location.pathname;
    moveHighlight(navRef.current, switched);
    if (!switched) return;
    // start each page at the top; Back and Forward keep the position the browser restores
    if (navigationType !== 'POP') window.scrollTo(0, 0);
    cascadeIn(mainRef.current.querySelector('.content'));
  }, [location.pathname, navigationType]);

  // the items move when the window height or font changes, so keep the highlight on its item
  useEffect(() => {
    const observer = new ResizeObserver(() => moveHighlight(navRef.current, false));
    observer.observe(navRef.current);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => moveHighlight(navRef.current, false), [lang]);

  return (
    <div className="app-shell">
      {menuOpen && <div className="sidebar-backdrop" onClick={() => setMenuOpen(false)} />}
      <aside
        id="sidebar"
        className={`sidebar${menuOpen ? ' open' : ''}`}
        onClick={(e) => e.target.closest('a') && setMenuOpen(false)}
      >
        <div className="brand">
          <div className="brand-mark">Z</div>
          <div style={{ minWidth: 0 }}>
            <div className="brand-name">ZATCA Invoicing</div>
            <div className="brand-sub-inline"><BiLines en="E-Invoicing" ar="الفوترة الإلكترونية" /></div>
          </div>
        </div>

        <div className="sidebar-workspace">
          <div className="workspace-avatar">{initials(user.company?.legalNameEn || user.email)}</div>
          <div style={{ minWidth: 0 }}>
            <div className="workspace-name" title={[user.company?.legalNameEn, user.company?.legalNameAr].filter(Boolean).join(' / ')}>
              {(lang === 'ar' && user.company?.legalNameAr) || user.company?.legalNameEn || <Bi en="Company" ar="الشركة" />}
            </div>
            <div className="workspace-sub">
              {user.company?.isTrialActive ? <Bi en="Trial workspace" ar="تجريبية" /> : <Bi en="Workspace" ar="مساحة العمل" />}
            </div>
          </div>
        </div>

        <nav className="sidebar-nav" ref={navRef}>
          <div className="nav-highlight" aria-hidden="true" />
          {NAV_SECTIONS.map((section) => {
            const items = section.items.filter((i) => {
              if (i.roles) return i.roles.includes(user.role);
              if (i.hideFor) return !i.hideFor.includes(user.role);
              return true;
            });
            if (items.length === 0) return null;
            return (
              <div key={section.group.en}>
                <p className="nav-group-label"><Bi {...section.group} /></p>
                <div className="nav-group-items">
                  {items.map((item) => {
                    const Icon = ICONS[item.icon];
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        className={`nav-item${location.pathname === item.to || (item.to !== '/' && location.pathname.startsWith(`${item.to}/`)) ? ' active' : ''}`}
                      >
                        {Icon && <Icon />}
                        <BiLines en={item.en} ar={item.ar} />
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="sidebar-spacer" />

        <div className="sidebar-footer-wrap">
          <div className="nav-item sidebar-help-item" style={{ cursor: 'default' }}>
            <IconHelp />
            <BiLines en="Help &amp; support" ar="المساعدة والدعم" />
          </div>

          <div className="sidebar-footer">
            <div className="user-avatar">{initials(user.email.split('@')[0])}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name">{user.email.split('@')[0]}</div>
              <div className="user-role"><Bi {...ROLE_LABELS[user.role]} /></div>
            </div>
            <span className="link" onClick={logout} title={t('Sign out', 'تسجيل الخروج')} style={{ fontSize: 16 }}>
              ⏻
            </span>
          </div>
        </div>
      </aside>

      <div className="main-area" ref={mainRef}>
        <div className="topbar">
          <button
            type="button"
            className="menu-toggle"
            aria-label="Open menu"
            aria-controls="sidebar"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(true)}
          >
            <IconMenu />
          </button>
          <span className="breadcrumb">
            <span className="breadcrumb-root"><Bi en="Workspace" ar="مساحة العمل" /> &gt; </span>
            <strong><Bi en={en} ar={ar} /></strong>
          </span>
          <div className="topbar-spacer" />
          <DevSwitcher />
          {user.company?.isTestCompany && <span className="badge test-badge"><Bi en="Test company" ar="شركة اختبار" /></span>}
          <LanguagePicker />
          {user.role === 'viewer' && <span className="badge"><Bi en="Read-only" ar="للقراءة فقط" /></span>}
          <span className="badge">
            {user.company?.isTrialActive ? <Bi en="Trial active" ar="الفترة التجريبية سارية" /> : <Bi en="Trial ended" ar="انتهت الفترة التجريبية" />}
          </span>
          <span className="bell-icon">
            <IconBell />
            <span className="bell-dot" />
          </span>
        </div>
        {children}
      </div>
    </div>
  );
}
