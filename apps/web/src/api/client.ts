import type {
  ApiErrorResponse,
  ApiResponse,
  ErrorCode,
  PaginationMeta,
} from '@campusdesk/shared';

export type ClientErrorCode = ErrorCode | 'NETWORK_ERROR';

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: ClientErrorCode;
  readonly requestId: string | undefined;
  readonly retryAfter: string | undefined;

  constructor(options: {
    status: number;
    code: ClientErrorCode;
    message: string;
    requestId?: string | undefined;
    retryAfter?: string | undefined;
  }) {
    super(options.message);
    this.name = 'ApiClientError';
    this.status = options.status;
    this.code = options.code;
    this.requestId = options.requestId;
    this.retryAfter = options.retryAfter;
  }
}

interface AuthBridge {
  getCsrfToken: () => string | null;
  onUnauthenticated: () => void;
}

let authBridge: AuthBridge = {
  getCsrfToken: () => null,
  onUnauthenticated: () => {},
};

export function configureApiAuthBridge(bridge: AuthBridge): void {
  authBridge = bridge;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  skipCsrf?: boolean;
  ignoreUnauthorized?: boolean;
  signal?: AbortSignal;
}

export interface ApiResult<T> {
  data: T;
  requestId: string;
  timestamp: string;
  pagination?: PaginationMeta | undefined;
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function buildQueryString(
  params: Record<string, string | number | boolean | undefined | null>,
): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) {
      continue;
    }
    const strValue = String(value);
    if (strValue === '') {
      continue;
    }
    searchParams.set(key, strValue);
  }
  const serialized = searchParams.toString();
  return serialized ? `?${serialized}` : '';
}

function isApiEnvelope(value: unknown): value is ApiResponse<unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    'success' in value &&
    typeof (value as { success: unknown }).success === 'boolean'
  );
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiResult<T>> {
  const method = options.method ?? 'GET';
  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  let requestBody: string | undefined;
  if (UNSAFE_METHODS.has(method)) {
    headers['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(options.body ?? {});

    if (!options.skipCsrf) {
      const csrfToken = authBridge.getCsrfToken();
      if (!csrfToken) {
        if (!options.ignoreUnauthorized) {
          authBridge.onUnauthenticated();
        }
        throw new ApiClientError({
          status: 401,
          code: 'UNAUTHENTICATED',
          message: 'Your session is not initialized. Please sign in.',
        });
      }
      headers['X-CSRF-Token'] = csrfToken;
    }
  }

  let response: Response;
  try {
    const fetchInit: RequestInit = {
      method,
      credentials: 'include',
      headers,
    };
    if (requestBody !== undefined) {
      fetchInit.body = requestBody;
    }
    if (options.signal !== undefined) {
      fetchInit.signal = options.signal;
    }
    response = await fetch(path, fetchInit);
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new ApiClientError({
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Unable to reach the CampusDesk server. Please check your connection and try again.',
    });
  }

  const retryAfter = response.headers.get('Retry-After') ?? undefined;

  let parsed: unknown = null;
  try {
    parsed = await response.json();
  } catch {
    parsed = null;
  }

  if (!response.ok) {
    const errorPayload = isApiEnvelope(parsed) && !parsed.success ? (parsed as ApiErrorResponse) : null;
    const code: ClientErrorCode = errorPayload?.error?.code ?? mapHttpStatusToFallbackCode(response.status);
    const message =
      errorPayload?.error?.message ??
      `Request failed with status ${response.status}.`;
    const requestId = errorPayload?.meta?.requestId;

    if (response.status === 401 && !options.ignoreUnauthorized) {
      authBridge.onUnauthenticated();
    }

    throw new ApiClientError({
      status: response.status,
      code,
      message,
      requestId,
      retryAfter,
    });
  }

  if (!isApiEnvelope(parsed) || !parsed.success) {
    throw new ApiClientError({
      status: response.status,
      code: 'INTERNAL_ERROR',
      message: 'Unexpected response format received from server.',
    });
  }

  return {
    data: parsed.data as T,
    requestId: parsed.meta.requestId,
    timestamp: parsed.meta.timestamp,
    pagination: parsed.meta.pagination,
  };
}

function mapHttpStatusToFallbackCode(status: number): ClientErrorCode {
  switch (status) {
    case 400:
      return 'VALIDATION_ERROR';
    case 401:
      return 'UNAUTHENTICATED';
    case 403:
      return 'FORBIDDEN';
    case 404:
      return 'NOT_FOUND';
    case 409:
      return 'CONFLICT';
    case 413:
      return 'PAYLOAD_TOO_LARGE';
    case 415:
      return 'UNSUPPORTED_MEDIA_TYPE';
    case 429:
      return 'RATE_LIMITED';
    default:
      return 'INTERNAL_ERROR';
  }
}
