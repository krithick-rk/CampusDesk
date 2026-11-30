import type {
  AuditOutcome,
  CommentVisibility,
  ComplaintPriority,
  ComplaintStatus,
} from '@campusdesk/shared';
import {
  formatAuditOutcomeLabel,
  formatPriorityLabel,
  formatStatusLabel,
  formatVisibilityLabel,
} from './formatters.js';

const STATUS_CLASS: Record<ComplaintStatus, string> = {
  submitted: 'badge-info',
  triaged: 'badge-info',
  assigned: 'badge-warning',
  in_progress: 'badge-warning',
  resolved: 'badge-success',
  closed: 'badge-neutral',
  reopened: 'badge-danger',
};

const PRIORITY_CLASS: Record<ComplaintPriority, string> = {
  low: 'badge-neutral',
  standard: 'badge-info',
  high: 'badge-warning',
  urgent: 'badge-danger',
};

const OUTCOME_CLASS: Record<AuditOutcome, string> = {
  SUCCESS: 'badge-success',
  DENIED: 'badge-warning',
  FAILURE: 'badge-danger',
};

export function StatusBadge({ status }: { status: ComplaintStatus }) {
  return <span className={`badge ${STATUS_CLASS[status]}`}>{formatStatusLabel(status)}</span>;
}

export function PriorityBadge({ priority }: { priority: ComplaintPriority }) {
  return (
    <span className={`badge ${PRIORITY_CLASS[priority]}`}>
      {formatPriorityLabel(priority)}
    </span>
  );
}

export function VisibilityBadge({ visibility }: { visibility: CommentVisibility }) {
  const cls = visibility === 'internal_staff' ? 'badge-warning' : 'badge-info';
  return <span className={`badge ${cls}`}>{formatVisibilityLabel(visibility)}</span>;
}

export function AuditOutcomeBadge({ outcome }: { outcome: AuditOutcome }) {
  return <span className={`badge ${OUTCOME_CLASS[outcome]}`}>{formatAuditOutcomeLabel(outcome)}</span>;
}
