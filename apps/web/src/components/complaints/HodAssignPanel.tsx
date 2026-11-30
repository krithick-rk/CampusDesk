import { useState, type FormEvent } from 'react';
import {
  assignComplaintSchema,
  type ComplaintDetailDto,
  type HodFacultyDto,
} from '@campusdesk/shared';
import { assignComplaintFaculty } from '../../api/complaints.js';
import { formatApiError } from '../../api/errors.js';
import { AlertBanner } from '../common/AlertBanner.js';
import { FormField } from '../common/FormField.js';
import { extractZodFieldErrors } from '../common/formatters.js';

export interface HodAssignPanelProps {
  complaint: ComplaintDetailDto;
  facultyList: HodFacultyDto[];
  onAssigned: () => Promise<void>;
}

export function HodAssignPanel({ complaint, facultyList, onAssigned }: HodAssignPanelProps) {
  const [facultyId, setFacultyId] = useState<string>(complaint.assignedTo?.id ?? '');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (complaint.status === 'resolved' || complaint.status === 'closed') {
    return null;
  }

  const isReassign = complaint.assignedTo !== null;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSubmitSuccess(null);

    const parsed = assignComplaintSchema.safeParse({ facultyId });
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    try {
      const assigned = await assignComplaintFaculty(complaint.id, parsed.data);
      setSubmitSuccess(`Assigned to ${assigned.assignedTo.displayName}.`);
      await onAssigned();
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to assign faculty member.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card stack-md">
      <h2 id="assign-heading" className="card-title">
        {isReassign ? 'Reassign Faculty' : 'Assign Faculty'}
      </h2>

      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}
      {submitSuccess ? <AlertBanner variant="success" message={submitSuccess} /> : null}

      {facultyList.length === 0 ? (
        <p className="text-muted" style={{ margin: 0 }}>
          No active faculty members found in your department.
        </p>
      ) : (
        <form className="stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
          <FormField
            id="assign-faculty"
            label="Assign Faculty Member"
            required
            error={fieldErrors['facultyId']}
          >
            <select
              id="assign-faculty"
              className="select"
              value={facultyId}
              onChange={(e) => setFacultyId(e.target.value)}
              aria-required="true"
              aria-invalid={Boolean(fieldErrors['facultyId'])}
              disabled={submitting}
            >
              <option value="">Select faculty member...</option>
              {facultyList.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.displayName} ({f.email})
                </option>
              ))}
            </select>
          </FormField>

          <div>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? 'Assigning...' : isReassign ? 'Reassign Faculty' : 'Assign Faculty'}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
