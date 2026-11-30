import { useState, type FormEvent } from 'react';
import {
  createCommentSchema,
  type CommentVisibility,
  type ComplaintStatus,
  type UserRole,
} from '@campusdesk/shared';
import { addComplaintComment } from '../../api/complaints.js';
import { formatApiError } from '../../api/errors.js';
import { AlertBanner } from '../common/AlertBanner.js';
import { describedByIds, FormField } from '../common/FormField.js';
import { extractZodFieldErrors } from '../common/formatters.js';

export interface CommentFormProps {
  complaintId: string;
  complaintStatus: ComplaintStatus;
  userRole: UserRole;
  onCommentAdded: () => Promise<void>;
}

export function CommentForm({
  complaintId,
  complaintStatus,
  userRole,
  onCommentAdded,
}: CommentFormProps) {
  const [body, setBody] = useState('');
  const [visibility, setVisibility] = useState<CommentVisibility>('student_visible');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const isClosed = complaintStatus === 'closed';
  const canUseInternalNotes = userRole === 'faculty' || userRole === 'hod';

  if (isClosed) {
    return (
      <section className="card" aria-labelledby="add-comment-heading">
        <h2 id="add-comment-heading" className="card-title">
          Add Comment
        </h2>
        <p className="text-muted" style={{ margin: 0 }}>
          Comments are disabled because this complaint is closed.
        </p>
      </section>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSubmitSuccess(null);

    const effectiveVisibility: CommentVisibility = canUseInternalNotes
      ? visibility
      : 'student_visible';

    const parsed = createCommentSchema.safeParse({
      body,
      visibility: effectiveVisibility,
    });

    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    try {
      await addComplaintComment(complaintId, parsed.data);
      setBody('');
      setVisibility('student_visible');
      setSubmitSuccess('Comment posted.');
      await onCommentAdded();
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to post comment.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card stack-md">
      <h2 id="add-comment-heading" className="card-title">
        Add Comment
      </h2>

      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}
      {submitSuccess ? <AlertBanner variant="success" message={submitSuccess} /> : null}

      <form className="stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <FormField
          id="comment-body"
          label="Comment"
          required
          hint={`${body.trim().length} / 2000 characters`}
          error={fieldErrors['body']}
        >
          <textarea
            id="comment-body"
            className="textarea"
            maxLength={2000}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors['body'])}
            aria-describedby={describedByIds('comment-body', true, Boolean(fieldErrors['body']))}
            disabled={submitting}
          />
        </FormField>

        {canUseInternalNotes ? (
          <FormField id="comment-visibility" label="Comment Visibility">
            <select
              id="comment-visibility"
              className="select"
              value={visibility}
              onChange={(e) => setVisibility(e.target.value as CommentVisibility)}
              disabled={submitting}
            >
              <option value="student_visible">Student Visible (notifies student)</option>
              <option value="internal_staff">Internal Staff Only (hidden from student)</option>
            </select>
          </FormField>
        ) : null}

        <div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Posting...' : 'Post Comment'}
          </button>
        </div>
      </form>
    </section>
  );
}
