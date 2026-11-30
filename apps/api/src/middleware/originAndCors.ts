import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { DatabaseHandle } from '../db/connection.js';
import { recordBestEffortAudit } from '../db/auditRepo.js';
import { sendError } from '../utils/http.js';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function createOriginAndCorsMiddleware(
  db: DatabaseHandle,
  allowedOrigins: readonly string[],
  now: () => number,
): RequestHandler {
  const allowedSet = new Set(allowedOrigins);

  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Vary', 'Origin');

    const originHeader = req.get('Origin');
    if (originHeader !== undefined) {
      if (allowedSet.has(originHeader)) {
        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader(
          'Access-Control-Allow-Methods',
          'GET, POST, PUT, PATCH, DELETE, OPTIONS',
        );
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-CSRF-Token');

        if (req.method === 'OPTIONS') {
          res.status(204).end();
          return;
        }

        next();
        return;
      }

      if (req.method === 'OPTIONS' || MUTATION_METHODS.has(req.method)) {
        recordBestEffortAudit(db, {
          actorUserId: req.user?.id ?? null,
          action: 'CSRF_VALIDATION_FAILED',
          targetType: 'session',
          targetId: null,
          requestId: req.requestId,
          outcome: 'DENIED',
          metadataMinimized: { reason: 'disallowed_origin' },
          createdAt: new Date(now()).toISOString(),
        });
        sendError(
          res,
          req.requestId,
          'CSRF_VALIDATION_FAILED',
          'Request origin is not allowed.',
        );
        return;
      }

      // Safe methods (GET/HEAD) with disallowed Origin receive no CORS allow headers
      next();
      return;
    }

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    if (MUTATION_METHODS.has(req.method)) {
      const refererHeader = req.get('Referer');
      if (refererHeader !== undefined) {
        let parsedOrigin: string | null = null;
        try {
          parsedOrigin = new URL(refererHeader).origin;
        } catch {
          parsedOrigin = null;
        }

        if (!parsedOrigin || !allowedSet.has(parsedOrigin)) {
          recordBestEffortAudit(db, {
            actorUserId: req.user?.id ?? null,
            action: 'CSRF_VALIDATION_FAILED',
            targetType: 'session',
            targetId: null,
            requestId: req.requestId,
            outcome: 'DENIED',
            metadataMinimized: { reason: 'disallowed_or_malformed_referer' },
            createdAt: new Date(now()).toISOString(),
          });
          sendError(
            res,
            req.requestId,
            'CSRF_VALIDATION_FAILED',
            'Request referer origin is invalid or not allowed.',
          );
          return;
        }
      }
    }

    next();
  };
}
