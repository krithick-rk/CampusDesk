import type { Response } from 'express';
import {
  ERROR_HTTP_STATUS,
  type ApiErrorResponse,
  type ApiSuccessResponse,
  type ErrorCode,
  type PaginationMeta,
} from '@campusdesk/shared';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string, statusCode?: number) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode ?? ERROR_HTTP_STATUS[code];
  }
}

export function buildPaginationMeta(page: number, limit: number, total: number): PaginationMeta {
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  return {
    page,
    limit,
    total,
    totalPages,
  };
}

export function sendSuccess<T>(
  res: Response,
  statusCode: number,
  requestId: string,
  data: T,
  pagination?: PaginationMeta,
): void {
  const meta: ApiSuccessResponse<T>['meta'] = pagination
    ? {
        requestId,
        timestamp: new Date().toISOString(),
        pagination,
      }
    : {
        requestId,
        timestamp: new Date().toISOString(),
      };

  const payload: ApiSuccessResponse<T> = {
    success: true,
    data,
    meta,
  };

  res.status(statusCode).json(payload);
}

export function sendError(
  res: Response,
  requestId: string,
  code: ErrorCode,
  message: string,
  statusCode?: number,
): void {
  const resolvedStatus = statusCode ?? ERROR_HTTP_STATUS[code];
  const payload: ApiErrorResponse = {
    success: false,
    error: {
      code,
      message,
    },
    meta: {
      requestId,
      timestamp: new Date().toISOString(),
    },
  };

  res.status(resolvedStatus).json(payload);
}
