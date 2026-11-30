/**
 * Canonical domain enumerations, error codes, and sort primitives for CampusDesk.
 * Frozen in Wave 1 per docs/API_CONTRACT.md, docs/DATA_DICTIONARY.md,
 * docs/PERMISSION_MATRIX.md, and docs/SECURITY_DESIGN.md.
 */

export const USER_ROLES = ['student', 'faculty', 'hod', 'admin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const COMPLAINT_STATUSES = [
  'submitted',
  'triaged',
  'assigned',
  'in_progress',
  'resolved',
  'closed',
  'reopened',
] as const;
export type ComplaintStatus = (typeof COMPLAINT_STATUSES)[number];

/**
 * Target statuses accepted by PATCH /api/complaints/:id/status.
 * 'submitted' is creation-only and 'assigned' is only set atomically via
 * POST /api/complaints/:id/assign (PATCH /status with 'assigned' returns 400 INVALID_STATE_TRANSITION).
 */
export const TRANSITIONABLE_STATUSES = [
  'triaged',
  'in_progress',
  'resolved',
  'closed',
  'reopened',
] as const;
export type TransitionableComplaintStatus = (typeof TRANSITIONABLE_STATUSES)[number];

export const COMPLAINT_PRIORITIES = ['low', 'standard', 'high', 'urgent'] as const;
export type ComplaintPriority = (typeof COMPLAINT_PRIORITIES)[number];

export const COMMENT_VISIBILITIES = ['student_visible', 'internal_staff'] as const;
export type CommentVisibility = (typeof COMMENT_VISIBILITIES)[number];

export const NOTIFICATION_TYPES = [
  'ticket_submitted',
  'ticket_assigned',
  'status_changed',
  'comment_added',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const AUDIT_OUTCOMES = ['SUCCESS', 'DENIED', 'FAILURE'] as const;
export type AuditOutcome = (typeof AUDIT_OUTCOMES)[number];

export const AUDIT_TARGET_TYPES = [
  'user',
  'complaint',
  'session',
  'department',
  'category',
  'system',
] as const;
export type AuditTargetType = (typeof AUDIT_TARGET_TYPES)[number];

export const AUDIT_ACTIONS = [
  'AUTH_LOGIN_SUCCESS',
  'AUTH_LOGIN_FAILED',
  'AUTH_LOGOUT',
  'COMPLAINT_CREATED',
  'COMPLAINT_TRIAGED',
  'COMPLAINT_METADATA_UPDATED',
  'COMPLAINT_ASSIGNED',
  'COMPLAINT_REASSIGNED',
  'COMPLAINT_STATUS_CHANGED',
  'COMPLAINT_COMMENT_ADDED',
  'USER_CREATED',
  'USER_UPDATED',
  'USER_SUSPENDED',
  'ROLE_MODIFIED',
  'USER_PASSWORD_RESET',
  'DEPARTMENT_CREATED',
  'DEPARTMENT_UPDATED',
  'CATEGORY_CREATED',
  'CATEGORY_UPDATED',
  'ADMIN_SUPPORT_COMPLAINT_LISTED',
  'ADMIN_SUPPORT_COMPLAINT_VIEWED',
  'ADMIN_SUPPORT_ACCESS_DENIED',
  'CSRF_VALIDATION_FAILED',
  'RATE_LIMIT_TRIGGERED',
  'UNAUTHORIZED_ACCESS_DENIED',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/**
 * Canonical API error codes per docs/API_CONTRACT.md §0.
 *
 * Note on PATCH /api/admin/users/:id active-assignment conflict:
 * Blocking a role or department change for a faculty member with active
 * ('assigned' or 'in_progress') complaints MUST return HTTP 409 with
 * error.code = 'CONFLICT' and a descriptive message referencing active
 * faculty assignments (matching docs/API_CONTRACT.md §0 & PROJECT.md).
 */
export const ERROR_CODES = [
  'VALIDATION_ERROR',
  'INVALID_UUID',
  'INVALID_STATE_TRANSITION',
  'UNAUTHENTICATED',
  'INVALID_CREDENTIALS',
  'CSRF_VALIDATION_FAILED',
  'FORBIDDEN',
  'SUPPORT_ACCESS_REQUIRED',
  'NOT_FOUND',
  'CONFLICT',
  'PAYLOAD_TOO_LARGE',
  'UNSUPPORTED_MEDIA_TYPE',
  'RATE_LIMITED',
  'INTERNAL_ERROR',
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

export const ERROR_HTTP_STATUS: Readonly<Record<ErrorCode, number>> = {
  VALIDATION_ERROR: 400,
  INVALID_UUID: 400,
  INVALID_STATE_TRANSITION: 400,
  UNAUTHENTICATED: 401,
  INVALID_CREDENTIALS: 401,
  CSRF_VALIDATION_FAILED: 403,
  FORBIDDEN: 403,
  SUPPORT_ACCESS_REQUIRED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  PAYLOAD_TOO_LARGE: 413,
  UNSUPPORTED_MEDIA_TYPE: 415,
  RATE_LIMITED: 429,
  INTERNAL_ERROR: 500,
};

export const COMPLAINT_SORT_FIELDS = [
  'createdAt',
  'updatedAt',
  'priority',
  'status',
] as const;
export type ComplaintSortField = (typeof COMPLAINT_SORT_FIELDS)[number];

export const SORT_ORDERS = ['asc', 'desc'] as const;
export type SortOrder = (typeof SORT_ORDERS)[number];
