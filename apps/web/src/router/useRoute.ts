import { useCallback, useEffect, useState } from 'react';
import type { UserRole } from '@campusdesk/shared';

export type AppRoute =
  | { name: 'root' }
  | { name: 'login' }
  | { name: 'student' }
  | { name: 'complaint_new' }
  | { name: 'complaint_detail'; id: string }
  | { name: 'faculty' }
  | { name: 'hod' }
  | { name: 'notifications' }
  | { name: 'admin' }
  | { name: 'admin_users' }
  | { name: 'admin_directories' }
  | { name: 'admin_audit' }
  | { name: 'admin_support'; id?: string | undefined }
  | { name: 'not_found'; path: string };

export function getDefaultRouteForRole(role: UserRole): string {
  switch (role) {
    case 'student':
      return '/student';
    case 'faculty':
      return '/faculty';
    case 'hod':
      return '/hod';
    case 'admin':
      return '/admin';
  }
}

export function parseRoute(pathname: string): AppRoute {
  const normalized = pathname !== '/' && pathname.endsWith('/') ? pathname.slice(0, -1) : pathname;

  if (normalized === '/' || normalized === '') {
    return { name: 'root' };
  }
  if (normalized === '/login') {
    return { name: 'login' };
  }
  if (normalized === '/student') {
    return { name: 'student' };
  }
  if (normalized === '/complaints/new') {
    return { name: 'complaint_new' };
  }
  if (normalized.startsWith('/complaints/')) {
    const id = decodeURIComponent(normalized.slice('/complaints/'.length));
    if (id && !id.includes('/')) {
      return { name: 'complaint_detail', id };
    }
  }
  if (normalized === '/faculty') {
    return { name: 'faculty' };
  }
  if (normalized === '/hod') {
    return { name: 'hod' };
  }
  if (normalized === '/notifications') {
    return { name: 'notifications' };
  }
  if (normalized === '/admin') {
    return { name: 'admin' };
  }
  if (normalized === '/admin/users') {
    return { name: 'admin_users' };
  }
  if (normalized === '/admin/directories') {
    return { name: 'admin_directories' };
  }
  if (normalized === '/admin/audit-events') {
    return { name: 'admin_audit' };
  }
  if (normalized === '/admin/support') {
    return { name: 'admin_support' };
  }
  if (normalized.startsWith('/admin/support/')) {
    const id = decodeURIComponent(normalized.slice('/admin/support/'.length));
    if (id && !id.includes('/')) {
      return { name: 'admin_support', id };
    }
  }

  return { name: 'not_found', path: normalized };
}

export function useRoute() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', onPopState);
    return () => {
      window.removeEventListener('popstate', onPopState);
    };
  }, []);

  const navigate = useCallback((to: string, options?: { replace?: boolean }) => {
    if (window.location.pathname === to) {
      return;
    }
    if (options?.replace) {
      window.history.replaceState(null, '', to);
    } else {
      window.history.pushState(null, '', to);
    }
    setPathname(to);
  }, []);

  const route = parseRoute(pathname);

  return {
    pathname,
    route,
    navigate,
  };
}
