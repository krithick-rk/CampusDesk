import type { NextFunction, Request, Response } from 'express';
import { AppError, sendError } from '../utils/http.js';

interface BodyParserError extends Error {
  status?: number;
  type?: string;
}

export function errorHandlerMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
): void {
  if (res.headersSent) {
    next(err);
    return;
  }

  const requestId = req.requestId ?? '00000000-0000-4000-8000-000000000000';

  if (err instanceof AppError) {
    sendError(res, requestId, err.code, err.message, err.statusCode);
    return;
  }

  if (err && typeof err === 'object') {
    const bodyErr = err as BodyParserError;
    if (bodyErr.type === 'entity.too.large' || bodyErr.status === 413) {
      sendError(
        res,
        requestId,
        'PAYLOAD_TOO_LARGE',
        'Request body exceeds the 100 KB limit.',
      );
      return;
    }

    if (err instanceof SyntaxError && 'body' in err) {
      sendError(
        res,
        requestId,
        'VALIDATION_ERROR',
        'Malformed JSON request body.',
      );
      return;
    }
  }

  console.error(
    `[api-error] requestId=${requestId} error=${
      err instanceof Error ? err.message : 'unknown'
    }`,
  );
  sendError(
    res,
    requestId,
    'INTERNAL_ERROR',
    'An internal server error occurred.',
  );
}
