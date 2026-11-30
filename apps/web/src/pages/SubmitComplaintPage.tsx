import { useEffect, useState, type FormEvent } from 'react';
import {
  COMPLAINT_PRIORITIES,
  createComplaintSchema,
  type CategorySummaryDto,
  type ComplaintPriority,
  type DepartmentSummaryDto,
} from '@campusdesk/shared';
import { createComplaint } from '../api/complaints.js';
import { getActiveCategories, getActiveDepartments } from '../api/directories.js';
import { formatApiError } from '../api/errors.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { describedByIds, FormField } from '../components/common/FormField.js';
import { extractZodFieldErrors, formatPriorityLabel } from '../components/common/formatters.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { useAuth } from '../context/AuthContext.js';

export function SubmitComplaintPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const { user, refreshUnreadCount } = useAuth();
  const [departments, setDepartments] = useState<DepartmentSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategorySummaryDto[]>([]);
  const [loadingDirs, setLoadingDirs] = useState(true);
  const [dirError, setDirError] = useState<string | null>(null);

  const [departmentId, setDepartmentId] = useState(user?.departmentId ?? '');
  const [categoryId, setCategoryId] = useState('');
  const [priority, setPriority] = useState<ComplaintPriority>('standard');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');

  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadDirectories(): Promise<void> {
      setLoadingDirs(true);
      setDirError(null);
      try {
        const [deps, cats] = await Promise.all([
          getActiveDepartments(),
          getActiveCategories(),
        ]);
        if (!active) {
          return;
        }
        setDepartments(deps);
        setCategories(cats);
        if (!departmentId && deps[0]) {
          setDepartmentId(deps[0].id);
        }
        if (cats[0]) {
          setCategoryId(cats[0].id);
        }
      } catch (err) {
        if (active) {
          setDirError(formatApiError(err, 'Failed to load departments and categories.'));
        }
      } finally {
        if (active) {
          setLoadingDirs(false);
        }
      }
    }
    void loadDirectories();
    return () => {
      active = false;
    };
  }, [departmentId]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFieldErrors({});
    setSubmitError(null);

    const parsed = createComplaintSchema.safeParse({
      departmentId,
      categoryId,
      subject,
      description,
      priority,
    });

    if (!parsed.success) {
      setFieldErrors(extractZodFieldErrors(parsed.error.issues));
      return;
    }

    setSubmitting(true);
    try {
      const created = await createComplaint(parsed.data);
      await refreshUnreadCount();
      onNavigate(`/complaints/${created.id}`);
    } catch (err) {
      setSubmitError(formatApiError(err, 'Failed to submit complaint.'));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingDirs) {
    return <LoadingState message="Loading submission form..." />;
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Submit New Complaint</h1>
          <p className="page-subtitle">
            Provide clear details so your department HOD can triage and assign your ticket.
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onNavigate('/student')}
        >
          Back to My Complaints
        </button>
      </div>

      {dirError ? <AlertBanner variant="error" message={dirError} /> : null}
      {submitError ? <AlertBanner variant="error" message={submitError} /> : null}

      <form className="card stack-md" onSubmit={(e) => void handleSubmit(e)} noValidate>
        <div className="form-grid form-grid-3">
          <FormField
            id="complaint-dept"
            label="Target Department"
            required
            error={fieldErrors['departmentId']}
          >
            <select
              id="complaint-dept"
              className="select"
              value={departmentId}
              onChange={(e) => setDepartmentId(e.target.value)}
              aria-required="true"
              aria-invalid={Boolean(fieldErrors['departmentId'])}
              disabled={submitting}
            >
              <option value="">Select department...</option>
              {departments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.code} — {d.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="complaint-category"
            label="Category"
            required
            error={fieldErrors['categoryId']}
          >
            <select
              id="complaint-category"
              className="select"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              aria-required="true"
              aria-invalid={Boolean(fieldErrors['categoryId'])}
              disabled={submitting}
            >
              <option value="">Select category...</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </FormField>

          <FormField
            id="complaint-priority"
            label="Priority"
            required
            error={fieldErrors['priority']}
          >
            <select
              id="complaint-priority"
              className="select"
              value={priority}
              onChange={(e) => setPriority(e.target.value as ComplaintPriority)}
              aria-required="true"
              disabled={submitting}
            >
              {COMPLAINT_PRIORITIES.map((p) => (
                <option key={p} value={p}>
                  {formatPriorityLabel(p)}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <FormField
          id="complaint-subject"
          label="Subject"
          required
          hint={`10–150 characters (${subject.trim().length} entered).`}
          error={fieldErrors['subject']}
        >
          <input
            id="complaint-subject"
            type="text"
            className="input"
            maxLength={150}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors['subject'])}
            aria-describedby={describedByIds(
              'complaint-subject',
              true,
              Boolean(fieldErrors['subject']),
            )}
            disabled={submitting}
          />
        </FormField>

        <FormField
          id="complaint-description"
          label="Detailed Description"
          required
          hint={`20–4000 characters (${description.trim().length} entered).`}
          error={fieldErrors['description']}
        >
          <textarea
            id="complaint-description"
            className="textarea"
            maxLength={4000}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-required="true"
            aria-invalid={Boolean(fieldErrors['description'])}
            aria-describedby={describedByIds(
              'complaint-description',
              true,
              Boolean(fieldErrors['description']),
            )}
            disabled={submitting}
          />
        </FormField>

        <div className="inline-wrap">
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting...' : 'Submit Complaint'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={submitting}
            onClick={() => onNavigate('/student')}
          >
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
