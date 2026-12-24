import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigationType } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { NAV_SECTIONS } from '../access.js';
import { cascadeIn, moveHighlight } from '../pageMotion.js';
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

export default function AppShell({ children, breadcrumb }) {
  const { user, logout } = useAuth();
  const location = useLocation();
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
            <div className="brand-sub-inline">E-Invoicing</div>
          </div>
        </div>

        <div className="sidebar-workspace">
          <div className="workspace-avatar">{initials(user.company?.legalNameEn || user.email)}</div>
          <div style={{ minWidth: 0 }}>
            <div className="workspace-name" title={user.company?.legalNameEn}>{user.company?.legalNameEn || 'Your company'}</div>
            <div className="workspace-sub">{user.company?.isTrialActive ? 'Trial workspace' : 'Workspace'}</div>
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
              <div key={section.group}>
                <p className="nav-group-label">{section.group}</p>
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
                        {item.label}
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
            Help &amp; support
          </div>

          <div className="sidebar-footer">
            <div className="user-avatar">{initials(user.email.split('@')[0])}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="user-name">{user.email.split('@')[0]}</div>
              <div className="user-role">{user.role === 'owner' ? 'Workspace owner' : user.role}</div>
            </div>
            <span className="link" onClick={logout} title="Sign out" style={{ fontSize: 16 }}>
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
            Workspace {breadcrumb && <> &gt; <strong>{breadcrumb}</strong></>}
          </span>
          <div className="topbar-spacer" />
          {user.role === 'viewer' && <span className="badge">Read-only</span>}
          <span className="badge">{user.company?.isTrialActive ? 'Trial active' : 'Trial ended'}</span>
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
