import { ApiClientError } from './client.js';

export function formatApiError(err: unknown, fallback = 'An unexpected error occurred.'): string {
  if (err instanceof ApiClientError) {
    switch (err.code) {
      case 'INVALID_CREDENTIALS':
        return 'Invalid email or password.';
      case 'UNAUTHENTICATED':
        return 'Your session has expired or is not active. Please sign in again.';
      case 'CSRF_VALIDATION_FAILED':
        return 'Security token validation failed. Refresh your session or sign in again before retrying.';
      case 'SUPPORT_ACCESS_REQUIRED':
        return err.message || 'Exceptional Support Access is not enabled for your administrator account.';
      case 'FORBIDDEN':
        return err.message || 'You do not have permission to perform this action.';
      case 'INVALID_UUID':
        return 'Invalid identifier format.';
      case 'NOT_FOUND':
        return err.message || 'The requested record was not found or is outside your access scope.';
      case 'CONFLICT':
        return err.message || 'This action conflicts with an existing record or active assignment.';
      case 'PAYLOAD_TOO_LARGE':
        return 'Submitted payload exceeds the 100 KB limit.';
      case 'UNSUPPORTED_MEDIA_TYPE':
        return 'Unsupported request media type. JSON content is required.';
      case 'RATE_LIMITED': {
        if (err.retryAfter) {
          return `Too many attempts. Please wait ${err.retryAfter} seconds and try again.`;
        }
        return 'Too many attempts. Please wait a moment and try again.';
      }
      case 'INTERNAL_ERROR':
        return err.requestId
          ? `An internal server error occurred. Reference ID: ${err.requestId}`
          : 'An internal server error occurred. Please try again later.';
      case 'NETWORK_ERROR':
      case 'VALIDATION_ERROR':
      case 'INVALID_STATE_TRANSITION':
      default:
        return err.message || fallback;
    }
  }

  if (err instanceof Error) {
    return err.message || fallback;
  }

  return fallback;
}
