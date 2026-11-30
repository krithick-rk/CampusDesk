import type {
  AuditOutcome,
  CommentVisibility,
  ComplaintPriority,
  ComplaintStatus,
  NotificationType,
  UserRole,
} from '@campusdesk/shared';

export function formatRoleLabel(role: UserRole): string {
  switch (role) {
    case 'student':
      return 'Student';
    case 'faculty':
      return 'Faculty';
    case 'hod':
      return 'HOD';
    case 'admin':
      return 'Administrator';
  }
}

export function formatStatusLabel(status: ComplaintStatus): string {
  switch (status) {
    case 'submitted':
      return 'Submitted';
    case 'triaged':
      return 'Triaged';
    case 'assigned':
      return 'Assigned';
    case 'in_progress':
      return 'In Progress';
    case 'resolved':
      return 'Resolved';
    case 'closed':
      return 'Closed';
    case 'reopened':
      return 'Reopened';
  }
}

export function formatPriorityLabel(priority: ComplaintPriority): string {
  switch (priority) {
    case 'low':
      return 'Low';
    case 'standard':
      return 'Standard';
    case 'high':
      return 'High';
    case 'urgent':
      return 'Urgent';
  }
}

export function formatVisibilityLabel(visibility: CommentVisibility): string {
  return visibility === 'internal_staff' ? 'Internal Staff Only' : 'Student Visible';
}

export function formatNotificationTypeLabel(type: NotificationType): string {
  switch (type) {
    case 'ticket_submitted':
      return 'Ticket Submitted';
    case 'ticket_assigned':
      return 'Ticket Assigned';
    case 'status_changed':
      return 'Status Changed';
    case 'comment_added':
      return 'Comment Added';
  }
}

export function formatAuditOutcomeLabel(outcome: AuditOutcome): string {
  switch (outcome) {
    case 'SUCCESS':
      return 'Success';
    case 'DENIED':
      return 'Denied';
    case 'FAILURE':
      return 'Failure';
  }
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) {
    return '—';
  }
  const timestamp = Date.parse(iso);
  if (Number.isNaN(timestamp)) {
    return iso;
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(timestamp));
}

export function extractZodFieldErrors(
  issues: ReadonlyArray<{ path?: ReadonlyArray<PropertyKey> | readonly (string | number)[]; message: string }>,
): Record<string, string> {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const rawFirst = issue.path && issue.path.length > 0 ? issue.path[0] : undefined;
    const key = rawFirst !== undefined ? String(rawFirst) : '_form';
    if (!fieldErrors[key]) {
      fieldErrors[key] = issue.message;
    }
  }
  return fieldErrors;
}
