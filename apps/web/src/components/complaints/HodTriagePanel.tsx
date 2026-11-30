import { useState, type FormEvent } from 'react';
import {
  COMPLAINT_PRIORITIES,
  updateComplaintMetadataSchema,
  type CategorySummaryDto,
  type ComplaintDetailDto,
  type ComplaintPriority,
} from '@campusdesk/shared';
import { updateComplaintMetadata } from '../../api/complaints.js';
import { formatApiError } from '../../api/errors.js';
import { AlertBanner } from '../common/AlertBanner.js';
import { FormField } from '../common/FormField.js';
import { extractZodFieldErrors, formatPriorityLabel } from '../common/formatters.js';

export interface HodTriagePanelProps {
  complaint: ComplaintDetailDto;
  categories: CategorySummaryDto[];
  onUpdated: () => Promise<void>;
}

export function HodTriagePanel({ complaint, categories, onUpdated }: HodTriagePanelProps) {
  const [priority, setPriority] = useState<ComplaintPriority>(complaint.priority);
  const [categoryId, setCategoryId] = useState<string>(complaint.category.id);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (complaint.status === 'closed') {
    return null;
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);
    setSubmitSuccess(null);

    const payload: { priority?: ComplaintPriority; categoryId?: string } = {};
    if (priority !== complaint.priority) {
      payload.priority = priority;
    }
    if (categoryId !== complaint.category.id) {
      payload.categoryId = categoryId;
    }

    const parsed = updateComplaintMetadataSchema.safeParse(payload);
    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      setSubmitError(
        parsed.error.issues[0]?.message ??
          'Change priority or category before saving triage metadata.',
      );
      return;
    }

    setSubmitting(true);
    try {
      await updateComplaintMetadata(complaint.id, parsed.data);
      setSubmitSuccess('Triage metadata updated.');
      await onUpdated();
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to update triage metadata.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="card stack-md">
      <h2 id="triage-heading" className="card-title">
        HOD Triage Metadata
      </h2>

      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}
      {submitSuccess ? <AlertBanner variant="success" message={submitSuccess} /> : null}

      <form className="stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <FormField id="triage-priority" label="Priority" error={fieldErrors['priority']}>
          <select
            id="triage-priority"
            className="select"
            value={priority}
            onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
            disabled={submitting}
          >
            {COMPLAINT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {formatPriorityLabel(p)}
              </option>
            ))}
          </select>
        </FormField>

        <FormField id="triage-category" label="Category" error={fieldErrors['categoryId']}>
          <select
            id="triage-category"
            className="select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={submitting}
          >
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </FormField>

        <div>
          <button type="submit" className="btn btn-secondary" disabled={submitting}>
            {submitting ? 'Saving...' : 'Save Triage Metadata'}
          </button>
        </div>
      </form>
    </section>
  );
}
