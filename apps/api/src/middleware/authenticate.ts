import type { NextFunction, Request, RequestHandler, Response } from 'express';
import {
  SESSION_COOKIE_NAME,
  SESSION_IDLE_TIMEOUT_MS,
  SESSION_LAST_SEEN_THROTTLE_MS,
} from '../config/security.js';
import type { DatabaseHandle } from '../db/connection.js';
import {
  findSessionWithUserByTokenHash,
  touchSessionLastSeen,
} from '../db/authRepo.js';
import { sendError } from '../utils/http.js';
import { hashSessionToken, parseCookies } from '../utils/tokens.js';

export function createAuthenticateMiddleware(
  db: DatabaseHandle,
  now: () => number,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const cookies = parseCookies(req.headers.cookie);
    const rawToken = cookies.get(SESSION_COOKIE_NAME);

    if (!rawToken || rawToken.length < 32) {
      sendError(
        res,
        req.requestId,
        'UNAUTHENTICATED',
        'Authentication required.',
      );
      return;
    }

    const tokenHash = hashSessionToken(rawToken);
    const record = findSessionWithUserByTokenHash(db, tokenHash);

    if (!record || record.revokedAt !== null || !record.isActive) {
      sendError(
        res,
        req.requestId,
        'UNAUTHENTICATED',
        'Authentication required.',
      );
      return;
    }

    const nowMs = now();
    const expiresAtMs = Date.parse(record.expiresAt);
    const lastSeenMs = Date.parse(record.lastSeenAt);

    if (
      Number.isNaN(expiresAtMs) ||
      Number.isNaN(lastSeenMs) ||
      nowMs >= expiresAtMs ||
      nowMs - lastSeenMs > SESSION_IDLE_TIMEOUT_MS
    ) {
      sendError(
        res,
        req.requestId,
        'UNAUTHENTICATED',
        'Session has expired.',
      );
      return;
    }

    if (nowMs - lastSeenMs >= SESSION_LAST_SEEN_THROTTLE_MS) {
      touchSessionLastSeen(db, record.sessionId, new Date(nowMs).toISOString());
    }

    req.user = {
      id: record.userId,
      email: record.email,
      displayName: record.displayName,
      role: record.role,
      departmentId: record.departmentId,
      department:
        record.departmentId && record.departmentCode && record.departmentName
          ? {
              id: record.departmentId,
              code: record.departmentCode,
              name: record.departmentName,
            }
          : null,
      supportAccessEnabled: record.supportAccessEnabled,
    };

    req.session = {
      id: record.sessionId,
      csrfSecret: record.csrfSecret,
    };

    next();
  };
}
