import { useMemo, useState, type FormEvent } from 'react';
import {
  canRoleRequestTargetStatus,
  isTransitionAllowedViaStatusEndpoint,
  isWithinReopenWindow,
  STATUS_ENDPOINT_TRANSITIONS,
  transitionStatusSchema,
  type ComplaintDetailDto,
  type TransitionableComplaintStatus,
  type UserRole,
} from '@campusdesk/shared';
import { transitionComplaintStatus } from '../../api/complaints.js';
import { formatApiError } from '../../api/errors.js';
import { AlertBanner } from '../common/AlertBanner.js';
import { describedByIds, FormField } from '../common/FormField.js';
import { extractZodFieldErrors, formatStatusLabel } from '../common/formatters.js';

export interface StatusTransitionPanelProps {
  complaint: ComplaintDetailDto;
  userRole: UserRole;
  onStatusUpdated: () => Promise<void>;
}

export function StatusTransitionPanel({
  complaint,
  userRole,
  onStatusUpdated,
}: StatusTransitionPanelProps) {
  const availableTargets = useMemo<TransitionableComplaintStatus[]>(() => {
    const fromTargets = STATUS_ENDPOINT_TRANSITIONS[complaint.status];
    return fromTargets.filter((target) => {
      if (!canRoleRequestTargetStatus(userRole, target)) {
        return false;
      }
      if (!isTransitionAllowedViaStatusEndpoint(complaint.status, target)) {
        return false;
      }
      if (complaint.status === 'reopened' && target === 'in_progress' && !complaint.assignedTo) {
        return false;
      }
      return true;
    });
  }, [complaint.assignedTo, complaint.status, userRole]);

  const [selectedTarget, setSelectedTarget] = useState<string>('');
  const [reason, setReason] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const effectiveTarget = (
    availableTargets.includes(selectedTarget as TransitionableComplaintStatus)
      ? selectedTarget
      : (availableTargets[0] ?? '')
  ) as TransitionableComplaintStatus | '';

  if (availableTargets.length === 0) {
    return null;
  }

  const reopenWindowOpen = isWithinReopenWindow(complaint.resolvedAt);
  const hasStudentVisibleComment = complaint.comments.some(
    (c) => c.visibility === 'student_visible',
  );

  const isReasonMandatory =
    effectiveTarget === 'reopened' ||
    (effectiveTarget === 'closed' &&
      (complaint.status === 'submitted' || complaint.status === 'triaged')) ||
    (effectiveTarget === 'resolved' && !hasStudentVisibleComment);

  const isReopenExpired = effectiveTarget === 'reopened' && !reopenWindowOpen;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSubmitSuccess(null);

    if (!effectiveTarget) {
      return;
    }

    if (isReopenExpired) {
      setSubmitError('The 7-day reopen window after resolution has expired.');
      return;
    }

    const trimmedReason = reason.trim();
    if (isReasonMandatory && trimmedReason.length === 0) {
      setFieldErrors({
        reason:
          effectiveTarget === 'resolved'
            ? 'Provide a resolution rationale or post a student-visible comment first.'
            : 'A reason is required for this status transition.',
      });
      return;
    }

    const parsed = transitionStatusSchema.safeParse({
      status: effectiveTarget,
      reason: trimmedReason || undefined,
    });

    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    try {
      await transitionComplaintStatus(complaint.id, parsed.data);
      setReason('');
      setSelectedTarget('');
      setSubmitSuccess(`Complaint status updated to ${formatStatusLabel(effectiveTarget)}.`);
      await onStatusUpdated();
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to update complaint status.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card stack-md">
      <h2 id="status-transition-heading" className="card-title">
        Update Status
      </h2>

      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}
      {submitSuccess ? <AlertBanner variant="success" message={submitSuccess} /> : null}

      {userRole === 'student' && complaint.status === 'resolved' && !reopenWindowOpen ? (
        <AlertBanner
          variant="info"
          message="The 7-day reopen window has expired. You may still close this resolved complaint."
        />
      ) : null}

      <form className="stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <FormField id="target-status" label="Target Status" required>
          <select
            id="target-status"
            className="select"
            value={effectiveTarget}
            onChange={(e) => setSelectedTarget(e.target.value)}
            disabled={submitting}
          >
            {availableTargets.map((target) => {
              const disabledOption = target === 'reopened' && !reopenWindowOpen;
              return (
                <option key={target} value={target} disabled={disabledOption}>
                  {formatStatusLabel(target)}
                  {disabledOption ? ' (7-day window expired)' : ''}
                </option>
              );
            })}
          </select>
        </FormField>

        <FormField
          id="transition-reason"
          label={isReasonMandatory ? 'Reason / Rationale' : 'Reason / Notes (Optional)'}
          required={isReasonMandatory}
          hint={
            effectiveTarget === 'resolved' && !hasStudentVisibleComment
              ? 'Required because no student-visible comment has been posted yet (max 500 chars).'
              : 'Max 500 characters.'
          }
          error={fieldErrors['reason']}
        >
          <textarea
            id="transition-reason"
            className="textarea"
            maxLength={500}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-required={isReasonMandatory}
            aria-invalid={Boolean(fieldErrors['reason'])}
            aria-describedby={describedByIds(
              'transition-reason',
              true,
              Boolean(fieldErrors['reason']),
            )}
            disabled={submitting || isReopenExpired}
          />
        </FormField>

        <div>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting || isReopenExpired}
          >
            {submitting
              ? 'Updating...'
              : `Mark as ${effectiveTarget ? formatStatusLabel(effectiveTarget) : 'Updated'}`}
          </button>
        </div>
      </form>
    </section>
  );
}
