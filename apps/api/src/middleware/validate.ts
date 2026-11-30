import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { ZodTypeAny } from 'zod';
import { uuidSchema } from '@campusdesk/shared';
import { sendError } from '../utils/http.js';

export function validateUuidParam(paramName = 'id'): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawValue = req.params[paramName];
    const parsed = uuidSchema.safeParse(rawValue);
    if (!parsed.success) {
      sendError(
        res,
        req.requestId,
        'INVALID_UUID',
        `Path parameter "${paramName}" must be a valid UUIDv4.`,
      );
      return;
    }

    req.validatedParams = {
      ...(req.validatedParams ?? {}),
      [paramName]: parsed.data,
    };
    next();
  };
}

export function validateBody(schema: ZodTypeAny): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const candidate = req.body === undefined ? {} : req.body;
    const parsed = schema.safeParse(candidate);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
        .join('; ');
      sendError(
        res,
        req.requestId,
        'VALIDATION_ERROR',
        details || 'Request body validation failed.',
      );
      return;
    }

    req.validatedBody = parsed.data;
    next();
  };
}

export function validateQuery(schema: ZodTypeAny): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const parsed = schema.safeParse(req.query);
    if (!parsed.success) {
      const details = parsed.error.issues
        .map((issue) => `${issue.path.join('.') || 'query'}: ${issue.message}`)
        .join('; ');
      sendError(
        res,
        req.requestId,
        'VALIDATION_ERROR',
        details || 'Query parameter validation failed.',
      );
      return;
    }

    req.validatedQuery = parsed.data;
    next();
  };
}
