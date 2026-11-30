import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { UserRole } from '@campusdesk/shared';
import { recordBestEffortAudit } from '../db/auditRepo.js';
import type { DatabaseHandle } from '../db/connection.js';
import { sendError } from '../utils/http.js';

export function createRequireRolesMiddleware(
  db: DatabaseHandle,
  now: () => number,
  ...allowedRoles: UserRole[]
): RequestHandler {
  const roleSet = new Set<UserRole>(allowedRoles);

  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, req.requestId, 'UNAUTHENTICATED', 'Authentication required.');
      return;
    }

    if (!roleSet.has(req.user.role)) {
      recordBestEffortAudit(db, {
        actorUserId: req.user.id,
        action: 'UNAUTHORIZED_ACCESS_DENIED',
        targetType: 'system',
        targetId: null,
        requestId: req.requestId,
        outcome: 'DENIED',
        metadataMinimized: {
          role: req.user.role,
          method: req.method,
          path: req.path,
        },
        createdAt: new Date(now()).toISOString(),
      });
      sendError(
        res,
        req.requestId,
        'FORBIDDEN',
        'You do not have permission to perform this action.',
      );
      return;
    }

    next();
  };
}

export function createRejectAdminRoutineComplaintsMiddleware(
  db: DatabaseHandle,
  now: () => number,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      sendError(res, req.requestId, 'UNAUTHENTICATED', 'Authentication required.');
      return;
    }

    if (req.user.role === 'admin') {
      recordBestEffortAudit(db, {
        actorUserId: req.user.id,
        action: 'UNAUTHORIZED_ACCESS_DENIED',
        targetType: 'complaint',
        targetId: null,
        requestId: req.requestId,
        outcome: 'DENIED',
        metadataMinimized: {
          reason: 'routine_complaint_access_denied_for_admin',
          method: req.method,
          path: req.path,
        },
        createdAt: new Date(now()).toISOString(),
      });
      sendError(
        res,
        req.requestId,
        'SUPPORT_ACCESS_REQUIRED',
        'Administrators must use audited support endpoints to inspect complaints.',
      );
      return;
    }

    next();
  };
}
