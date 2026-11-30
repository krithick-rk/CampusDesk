import type {
  ComplaintStatus,
  TransitionableComplaintStatus,
  UserRole,
} from './domain.js';

export const REOPEN_WINDOW_DAYS = 7;
export const REOPEN_WINDOW_MS = REOPEN_WINDOW_DAYS * 24 * 60 * 60 * 1000;

/**
 * Full complaint lifecycle state transition map (docs/PERMISSION_MATRIX.md §4).
 * Includes 'assigned' transitions executed atomically via POST /api/complaints/:id/assign.
 */
export const ALLOWED_STATUS_TRANSITIONS: Readonly<
  Record<ComplaintStatus, readonly ComplaintStatus[]>
> = {
  submitted: ['triaged', 'assigned', 'closed'],
  triaged: ['assigned', 'closed'],
  assigned: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed', 'reopened'],
  reopened: ['assigned', 'in_progress'],
  closed: [],
};

/**
 * Transitions allowed exclusively through PATCH /api/complaints/:id/status.
 * 'assigned' is excluded here and must use POST /api/complaints/:id/assign.
 */
export const STATUS_ENDPOINT_TRANSITIONS: Readonly<
  Record<ComplaintStatus, readonly TransitionableComplaintStatus[]>
> = {
  submitted: ['triaged', 'closed'],
  triaged: ['closed'],
  assigned: ['in_progress'],
  in_progress: ['resolved'],
  resolved: ['closed', 'reopened'],
  reopened: ['in_progress'],
  closed: [],
};

/**
 * Tier-1 RBAC target-status allowlist for PATCH /api/complaints/:id/status.
 */
export const ROLE_ALLOWED_STATUS_TARGETS: Readonly<
  Record<UserRole, readonly TransitionableComplaintStatus[]>
> = {
  student: ['closed', 'reopened'],
  faculty: ['in_progress', 'resolved'],
  hod: ['triaged', 'in_progress', 'resolved', 'closed'],
  admin: [],
};

export function canRoleRequestTargetStatus(
  role: UserRole,
  targetStatus: TransitionableComplaintStatus,
): boolean {
  return ROLE_ALLOWED_STATUS_TARGETS[role].includes(targetStatus);
}

export function isTransitionAllowed(
  fromStatus: ComplaintStatus,
  toStatus: ComplaintStatus,
): boolean {
  return ALLOWED_STATUS_TRANSITIONS[fromStatus].includes(toStatus);
}

export function isTransitionAllowedViaStatusEndpoint(
  fromStatus: ComplaintStatus,
  toStatus: TransitionableComplaintStatus,
): boolean {
  return STATUS_ENDPOINT_TRANSITIONS[fromStatus].includes(toStatus);
}

export function isWithinReopenWindow(
  resolvedAtIso: string | null | undefined,
  nowMs: number = Date.now(),
): boolean {
  if (!resolvedAtIso) {
    return false;
  }
  const resolvedMs = Date.parse(resolvedAtIso);
  if (Number.isNaN(resolvedMs)) {
    return false;
  }
  const elapsedMs = nowMs - resolvedMs;
  return elapsedMs >= 0 && elapsedMs <= REOPEN_WINDOW_MS;
}
