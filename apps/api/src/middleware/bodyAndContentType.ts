import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { MAX_JSON_BODY_LIMIT } from '../config/security.js';
import { sendError } from '../utils/http.js';

const MUTATION_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function requireJsonContentType(
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (!MUTATION_METHODS.has(req.method)) {
    next();
    return;
  }

  if (!req.is('application/json')) {
    sendError(
      res,
      req.requestId,
      'UNSUPPORTED_MEDIA_TYPE',
      'Content-Type must be application/json.',
    );
    return;
  }

  next();
}

export const jsonBodyParser: RequestHandler = express.json({
  limit: MAX_JSON_BODY_LIMIT,
  strict: true,
});
