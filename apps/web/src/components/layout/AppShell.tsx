import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import type { UserRole } from '@campusdesk/shared';
import { useAuth } from '../../context/AuthContext.js';
import { getDefaultRouteForRole } from '../../router/useRoute.js';
import { formatRoleLabel } from '../common/formatters.js';

interface NavItem {
  label: string;
  href: string;
}

const NAV_BY_ROLE: Record<UserRole, readonly NavItem[]> = {
  student: [
    { label: 'My Complaints', href: '/student' },
    { label: 'Submit Complaint', href: '/complaints/new' },
    { label: 'Notifications', href: '/notifications' },
  ],
  faculty: [
    { label: 'Assigned Queue', href: '/faculty' },
    { label: 'Notifications', href: '/notifications' },
  ],
  hod: [
    { label: 'Department Queue', href: '/hod' },
    { label: 'Notifications', href: '/notifications' },
  ],
  admin: [
    { label: 'Overview', href: '/admin' },
    { label: 'Users', href: '/admin/users' },
    { label: 'Directories', href: '/admin/directories' },
    { label: 'Audit Logs', href: '/admin/audit-events' },
    { label: 'Support Access', href: '/admin/support' },
    { label: 'Notifications', href: '/notifications' },
  ],
};

export interface AppShellProps {
  title: string;
  currentPath: string;
  onNavigate: (to: string) => void;
  children: ReactNode;
}

export function AppShell({ title, currentPath, onNavigate, children }: AppShellProps) {
  const { user, unreadCount, logout } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);
  const mainRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    document.title = `${title} — CampusDesk`;
    mainRef.current?.focus();
  }, [title, currentPath]);

  const handleLinkClick = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate(href);
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      onNavigate('/login');
    } finally {
      setLoggingOut(false);
    }
  };

  if (!user) {
    return (
      <div className="app-shell">
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <main id="main-content" ref={mainRef} tabIndex={-1} className="login-wrapper">
          {children}
        </main>
      </div>
    );
  }

  const navItems = NAV_BY_ROLE[user.role];
  const homeHref = getDefaultRouteForRole(user.role);
  const deptLabel = user.department
    ? `${user.department.code} — ${user.department.name}`
    : user.role === 'admin'
      ? 'System Administration'
      : 'Department Unassigned';

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      <header className="app-header">
        <div className="app-header-inner">
          <div className="brand-row">
            <a className="brand-link" href={homeHref} onClick={handleLinkClick(homeHref)}>
              <span className="brand-badge">CD</span>
              <span>CampusDesk</span>
            </a>
          </div>

          <div className="header-actions">
            <div className="user-badge" aria-label="Signed-in account">
              <span className="user-badge-name">{user.displayName}</span>
              <span className="user-badge-meta">
                {formatRoleLabel(user.role)} · {deptLabel}
              </span>
            </div>

            <a
              href="/notifications"
              onClick={handleLinkClick('/notifications')}
              className="btn btn-secondary btn-sm"
              aria-label={`Notifications (${unreadCount} unread)`}
            >
              <span>Alerts</span>
              {unreadCount > 0 ? <span className="unread-pill">{unreadCount}</span> : null}
            </a>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={loggingOut}
              onClick={() => void handleLogout()}
            >
              {loggingOut ? 'Signing out...' : 'Sign out'}
            </button>
          </div>
        </div>

        <nav className="primary-nav" aria-label="Primary navigation">
          <ul className="primary-nav-list">
            {navItems.map((item) => {
              const isCurrent =
                currentPath === item.href ||
                (item.href === '/admin/support' && currentPath.startsWith('/admin/support/'));
              return (
                <li key={item.href}>
                  <a
                    href={item.href}
                    className="nav-link"
                    aria-current={isCurrent ? 'page' : undefined}
                    onClick={handleLinkClick(item.href)}
                  >
                    {item.label}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </header>

      <main id="main-content" ref={mainRef} tabIndex={-1} className="app-main">
        {children}
      </main>

      <footer className="app-footer">
        <div className="app-footer-inner">
          <span>CampusDesk — University Student Services &amp; Grievance Management System</span>
          <span>Secure Mode · Server-Authoritative RBAC/ABAC</span>
        </div>
      </footer>
    </div>
  );
}
