import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { AuthUserDto, LoginInput } from '@campusdesk/shared';
import {
  getCsrfRequest,
  getMeRequest,
  getSessionRequest,
  loginRequest,
  logoutRequest,
} from '../api/auth.js';
import { configureApiAuthBridge } from '../api/client.js';
import { listNotifications } from '../api/notifications.js';

interface AuthContextValue {
  user: AuthUserDto | null;
  csrfToken: string | null;
  isBootstrapping: boolean;
  sessionNotice: string | null;
  unreadCount: number;
  login: (input: LoginInput) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  refreshCsrf: () => Promise<string | null>;
  refreshUnreadCount: () => Promise<void>;
  clearSessionNotice: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);
  const [unreadCount, setUnreadCount] = useState<number>(0);

  // Strict in-memory CSRF & user refs (never persisted in Web Storage).
  const csrfTokenRef = useRef<string | null>(null);
  const userRef = useRef<AuthUserDto | null>(null);

  const setAuthMemory = useCallback(
    (nextUser: AuthUserDto | null, nextCsrf: string | null) => {
      userRef.current = nextUser;
      csrfTokenRef.current = nextCsrf;
      setUser(nextUser);
      setCsrfToken(nextCsrf);
      if (!nextUser) {
        setUnreadCount(0);
      }
    },
    [],
  );

  const handleUnauthenticated = useCallback(() => {
    const wasAuthenticated = userRef.current !== null;
    setAuthMemory(null, null);
    if (wasAuthenticated) {
      setSessionNotice('Your session has expired or was revoked. Please sign in again.');
    }
  }, [setAuthMemory]);

  useEffect(() => {
    configureApiAuthBridge({
      getCsrfToken: () => csrfTokenRef.current,
      onUnauthenticated: handleUnauthenticated,
    });
  }, [handleUnauthenticated]);

  const refreshUnreadCount = useCallback(async () => {
    if (!userRef.current) {
      setUnreadCount(0);
      return;
    }
    try {
      const result = await listNotifications({ unreadOnly: true, page: 1, limit: 1 });
      const total = result.pagination?.total ?? result.items.length;
      setUnreadCount(total);
    } catch {
      // Non-fatal; unread badge will refresh on next navigation or action.
    }
  }, []);

  useEffect(() => {
    let active = true;

    async function bootstrap(): Promise<void> {
      try {
        const sessionData = await getSessionRequest();
        if (!active) {
          return;
        }
        csrfTokenRef.current = sessionData.csrfToken;
        setCsrfToken(sessionData.csrfToken);

        let hydratedUser: AuthUserDto = {
          id: sessionData.user.id,
          email: sessionData.user.email,
          displayName: sessionData.user.displayName,
          role: sessionData.user.role,
          departmentId: sessionData.user.departmentId,
          department: null,
          supportAccessEnabled: Boolean(sessionData.user.supportAccessEnabled),
        };

        try {
          const meData = await getMeRequest();
          if (!active) {
            return;
          }
          hydratedUser = {
            id: meData.id,
            email: meData.email,
            displayName: meData.displayName,
            role: meData.role,
            departmentId: meData.department?.id ?? sessionData.user.departmentId,
            department: meData.department,
            supportAccessEnabled: Boolean(meData.supportAccessEnabled),
          };
        } catch {
          // If /api/me fails independently while session exists, keep session user fallback.
        }

        if (!active) {
          return;
        }
        setAuthMemory(hydratedUser, sessionData.csrfToken);
        await refreshUnreadCount();
      } catch {
        if (!active) {
          return;
        }
        setAuthMemory(null, null);
      } finally {
        if (active) {
          setIsBootstrapping(false);
        }
      }
    }

    void bootstrap();

    return () => {
      active = false;
    };
  }, [refreshUnreadCount, setAuthMemory]);

  const login = useCallback(
    async (input: LoginInput): Promise<AuthUserDto> => {
      const data = await loginRequest(input);
      const normalizedUser: AuthUserDto = {
        id: data.user.id,
        email: data.user.email,
        displayName: data.user.displayName,
        role: data.user.role,
        departmentId: data.user.departmentId,
        department: data.user.department ?? null,
        supportAccessEnabled: Boolean(data.user.supportAccessEnabled),
      };
      setSessionNotice(null);
      setAuthMemory(normalizedUser, data.csrfToken);
      await refreshUnreadCount();
      return normalizedUser;
    },
    [refreshUnreadCount, setAuthMemory],
  );

  const logout = useCallback(async (): Promise<void> => {
    try {
      if (csrfTokenRef.current) {
        await logoutRequest();
      }
    } catch {
      // Always wipe client auth state regardless of server/network outcome.
    } finally {
      setSessionNotice(null);
      setAuthMemory(null, null);
    }
  }, [setAuthMemory]);

  const refreshCsrf = useCallback(async (): Promise<string | null> => {
    const data = await getCsrfRequest();
    csrfTokenRef.current = data.csrfToken;
    setCsrfToken(data.csrfToken);
    return data.csrfToken;
  }, []);

  const clearSessionNotice = useCallback(() => {
    setSessionNotice(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      csrfToken,
      isBootstrapping,
      sessionNotice,
      unreadCount,
      login,
      logout,
      refreshCsrf,
      refreshUnreadCount,
      clearSessionNotice,
    }),
    [
      user,
      csrfToken,
      isBootstrapping,
      sessionNotice,
      unreadCount,
      login,
      logout,
      refreshCsrf,
      refreshUnreadCount,
      clearSessionNotice,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider.');
  }
  return ctx;
}
