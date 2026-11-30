export const SESSION_COOKIE_NAME = 'campusdesk_session';

export const SESSION_IDLE_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes
export const SESSION_ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000; // 8 hours
export const SESSION_LAST_SEEN_THROTTLE_MS = 60 * 1000; // 60 seconds

export const LOGIN_RATE_LIMIT_WINDOW_MS = 60 * 1000; // 60 seconds
export const LOGIN_MAX_EMAIL_IP_FAILURES = 5;
export const LOGIN_MAX_IP_ATTEMPTS = 20;

export const MAX_JSON_BODY_LIMIT = '100kb';

export function buildSessionCookieOptions(isTls: boolean): {
  httpOnly: true;
  sameSite: 'strict';
  path: '/';
  secure: boolean;
} {
  return {
    httpOnly: true,
    sameSite: 'strict',
    path: '/',
    secure: isTls,
  };
}
