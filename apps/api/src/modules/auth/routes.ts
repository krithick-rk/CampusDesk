import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  loginSchema,
  type CsrfResponseData,
  type LoginResponseData,
  type MeResponseData,
  type SessionResponseData,
} from '@campusdesk/shared';
import {
  buildSessionCookieOptions,
  SESSION_ABSOLUTE_TIMEOUT_MS,
  SESSION_COOKIE_NAME,
} from '../../config/security.js';
import { insertAuditEvent, recordBestEffortAudit } from '../../db/auditRepo.js';
import {
  createSession,
  findUserForLoginByEmail,
  incrementFailedLoginAttempts,
  resetFailedLoginAttempts,
  revokeSessionById,
  revokeSessionByTokenHash,
} from '../../db/authRepo.js';
import { runInImmediateTransaction, type DatabaseHandle } from '../../db/connection.js';
import type { LoginRateLimiter } from '../../middleware/rateLimit.js';
import { validateBody } from '../../middleware/validate.js';
import { sendError, sendSuccess } from '../../utils/http.js';
import { verifyDummyPassword, verifyPassword } from '../../utils/password.js';
import {
  computeCsrfToken,
  generateOpaqueToken256,
  hashSessionToken,
  parseCookies,
  sha256Prefix,
} from '../../utils/tokens.js';

export interface AuthRouterDeps {
  db: DatabaseHandle;
  isTls: boolean;
  now: () => number;
  rateLimiter: LoginRateLimiter | null;
  authenticate: import('express').RequestHandler;
  csrf: import('express').RequestHandler;
}

export function createAuthRouter(deps: AuthRouterDeps): Router {
  const router = Router();

  router.post('/auth/login', async (req: Request, res: Response) => {
    const nowMs = deps.now();
    const nowIso = new Date(nowMs).toISOString();
    const clientIp = req.ip || req.socket.remoteAddress || '127.0.0.1';

    const rawBody =
      req.body !== null && typeof req.body === 'object' && !Array.isArray(req.body)
        ? (req.body as Record<string, unknown>)
        : null;
    const candidateEmail =
      rawBody && typeof rawBody.email === 'string'
        ? rawBody.email.trim().toLowerCase()
        : null;

    if (deps.rateLimiter) {
      const rateCheck = deps.rateLimiter.checkAndConsumeIpAttempt(
        clientIp,
        candidateEmail,
        nowMs,
      );
      if (!rateCheck.allowed) {
        res.setHeader('Retry-After', String(rateCheck.retryAfterSeconds));
        recordBestEffortAudit(deps.db, {
          actorUserId: null,
          action: 'RATE_LIMIT_TRIGGERED',
          targetType: 'session',
          targetId: null,
          requestId: req.requestId,
          outcome: 'DENIED',
          metadataMinimized: {
            reason: rateCheck.reason,
            emailSha256Prefix: candidateEmail ? sha256Prefix(candidateEmail) : null,
          },
          createdAt: nowIso,
        });
        sendError(
          res,
          req.requestId,
          'RATE_LIMITED',
          'Too many login attempts. Please try again later.',
        );
        return;
      }
    }

    const parsed = loginSchema.safeParse(req.body === undefined ? {} : req.body);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      sendError(
        res,
        req.requestId,
        'VALIDATION_ERROR',
        details || 'Invalid login request.',
      );
      return;
    }

    const { email, password } = parsed.data;
    const user = findUserForLoginByEmail(deps.db, email);

    let passwordValid = false;
    if (!user || !user.isActive) {
      await verifyDummyPassword(password);
    } else {
      passwordValid = await verifyPassword(password, user.passwordHash);
    }

    if (!user || !user.isActive || !passwordValid) {
      deps.rateLimiter?.recordFailure(clientIp, email, nowMs);
      if (user) {
        try {
          incrementFailedLoginAttempts(deps.db, user.id, nowIso);
        } catch {
          // Telemetry failure must not alter 401 response parity
        }
      }
      recordBestEffortAudit(deps.db, {
        actorUserId: user ? user.id : null,
        action: 'AUTH_LOGIN_FAILED',
        targetType: 'session',
        targetId: null,
        requestId: req.requestId,
        outcome: 'FAILURE',
        metadataMinimized: {
          emailSha256Prefix: sha256Prefix(email),
          reason: 'invalid_credentials',
        },
        createdAt: nowIso,
      });
      sendError(res, req.requestId, 'INVALID_CREDENTIALS', 'Invalid email or password.');
      return;
    }

    deps.rateLimiter?.clearFailures(clientIp, email);

    const cookies = parseCookies(req.headers.cookie);
    const priorToken = cookies.get(SESSION_COOKIE_NAME);

    const rawToken = generateOpaqueToken256();
    const tokenHash = hashSessionToken(rawToken);
    const csrfSecret = generateOpaqueToken256();
    const sessionId = crypto.randomUUID();
    const expiresAt = new Date(nowMs + SESSION_ABSOLUTE_TIMEOUT_MS).toISOString();

    runInImmediateTransaction(deps.db, () => {
      if (priorToken && priorToken.length > 0) {
        revokeSessionByTokenHash(deps.db, hashSessionToken(priorToken), nowIso);
      }
      resetFailedLoginAttempts(deps.db, user.id, nowIso);
      createSession(deps.db, {
        id: sessionId,
        tokenHash,
        csrfSecret,
        userId: user.id,
        createdAt: nowIso,
        lastSeenAt: nowIso,
        expiresAt,
      });
      insertAuditEvent(deps.db, {
        actorUserId: user.id,
        action: 'AUTH_LOGIN_SUCCESS',
        targetType: 'session',
        targetId: sessionId,
        requestId: req.requestId,
        outcome: 'SUCCESS',
        metadataMinimized: { role: user.role },
        createdAt: nowIso,
      });
    });

    const csrfToken = computeCsrfToken(csrfSecret, sessionId);
    res.cookie(SESSION_COOKIE_NAME, rawToken, buildSessionCookieOptions(deps.isTls));
    res.setHeader('Cache-Control', 'no-store');

    const data: LoginResponseData = {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        departmentId: user.departmentId,
        department:
          user.departmentId && user.departmentCode && user.departmentName
            ? {
                id: user.departmentId,
                code: user.departmentCode,
                name: user.departmentName,
              }
            : null,
        supportAccessEnabled: user.supportAccessEnabled,
      },
      csrfToken,
    };

    sendSuccess(res, 200, req.requestId, data);
  });

  router.post(
    '/auth/logout',
    deps.authenticate,
    deps.csrf,
    (req: Request, res: Response) => {
      const nowIso = new Date(deps.now()).toISOString();
      const session = req.session!;
      const user = req.user!;

      runInImmediateTransaction(deps.db, () => {
        revokeSessionById(deps.db, session.id, nowIso);
        insertAuditEvent(deps.db, {
          actorUserId: user.id,
          action: 'AUTH_LOGOUT',
          targetType: 'session',
          targetId: session.id,
          requestId: req.requestId,
          outcome: 'SUCCESS',
          metadataMinimized: null,
          createdAt: nowIso,
        });
      });

      res.clearCookie(SESSION_COOKIE_NAME, buildSessionCookieOptions(deps.isTls));
      res.setHeader('Cache-Control', 'no-store');
      sendSuccess(res, 200, req.requestId, { message: 'Successfully logged out.' });
    },
  );

  router.get('/auth/session', deps.authenticate, (req: Request, res: Response) => {
    const user = req.user!;
    const session = req.session!;
    const csrfToken = computeCsrfToken(session.csrfSecret, session.id);

    res.setHeader('Cache-Control', 'no-store');
    const data: SessionResponseData = {
      user: {
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        departmentId: user.departmentId,
        supportAccessEnabled: user.supportAccessEnabled,
      },
      csrfToken,
    };
    sendSuccess(res, 200, req.requestId, data);
  });

  router.get('/auth/csrf', deps.authenticate, (req: Request, res: Response) => {
    const session = req.session!;
    const csrfToken = computeCsrfToken(session.csrfSecret, session.id);

    res.setHeader('Cache-Control', 'no-store');
    const data: CsrfResponseData = { csrfToken };
    sendSuccess(res, 200, req.requestId, data);
  });

  router.get('/me', deps.authenticate, (req: Request, res: Response) => {
    const user = req.user!;
    const data: MeResponseData = {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      department: user.department,
      supportAccessEnabled: user.supportAccessEnabled,
    };
    sendSuccess(res, 200, req.requestId, data);
  });

  return router;
}

// Keep validateBody referenced cleanly if unused in auth module
void validateBody;
