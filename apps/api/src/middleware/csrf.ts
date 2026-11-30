import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { recordBestEffortAudit } from '../db/auditRepo.js';
import type { DatabaseHandle } from '../db/connection.js';
import { sendError } from '../utils/http.js';
import { computeCsrfToken, timingSafeEqualStrings } from '../utils/tokens.js';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createCsrfMiddleware(
  db: DatabaseHandle,
  now: () => number,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!MUTATION_METHODS.has(req.method)) {
      next();
      return;
    }

    if (!req.session || !req.user) {
      sendError(res, req.requestId, 'UNAUTHENTICATED', 'Authentication required.');
      return;
    }

    const providedToken = req.get('X-CSRF-Token');
    const expectedToken = computeCsrfToken(req.session.csrfSecret, req.session.id);

    if (
      typeof providedToken !== 'string' ||
      providedToken.length === 0 ||
      !timingSafeEqualStrings(providedToken, expectedToken)
    ) {
      recordBestEffortAudit(db, {
        actorUserId: req.user.id,
        action: 'CSRF_VALIDATION_FAILED',
        targetType: 'session',
        targetId: req.session.id,
        requestId: req.requestId,
        outcome: 'DENIED',
        metadataMinimized: { method: req.method, path: req.path },
        createdAt: new Date(now()).toISOString(),
      });
      sendError(
        res,
        req.requestId,
        'CSRF_VALIDATION_FAILED',
        'Invalid or missing CSRF token.',
      );
      return;
    }

    next();
  };
}
