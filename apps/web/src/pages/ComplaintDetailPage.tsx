import { useCallback, useEffect, useState } from 'react';
import {
  uuidSchema,
  type CategorySummaryDto,
  type ComplaintDetailDto,
  type HodFacultyDto,
} from '@campusdesk/shared';
import { getComplaintDetail } from '../api/complaints.js';
import { getActiveCategories } from '../api/directories.js';
import { formatApiError } from '../api/errors.js';
import { getHodFaculty } from '../api/hod.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { formatDateTime } from '../components/common/formatters.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { PriorityBadge, StatusBadge } from '../components/common/StatusBadge.js';
import { CommentForm } from '../components/complaints/CommentForm.js';
import { CommentThread } from '../components/complaints/CommentThread.js';
import { ComplaintTimeline } from '../components/complaints/ComplaintTimeline.js';
import { HodAssignPanel } from '../components/complaints/HodAssignPanel.js';
import { HodTriagePanel } from '../components/complaints/HodTriagePanel.js';
import { StatusTransitionPanel } from '../components/complaints/StatusTransitionPanel.js';
import { useAuth } from '../context/AuthContext.js';
import { getDefaultRouteForRole } from '../router/useRoute.js';

export function ComplaintDetailPage({
  complaintId,
  onNavigate,
}: {
  complaintId: string;
  onNavigate: (to: string) => void;
}) {
  const { user, refreshUnreadCount } = useAuth();
  const [complaint, setComplaint] = useState<ComplaintDetailDto | null>(null);
  const [categories, setCategories] = useState<CategorySummaryDto[]>([]);
  const [facultyList, setFacultyList] = useState<HodFacultyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    const validId = uuidSchema.safeParse(complaintId);
    if (!validId.success) {
      setError('Invalid complaint identifier format.');
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const detail = await getComplaintDetail(validId.data);
      setComplaint(detail);

      if (user?.role === 'hod') {
        const [cats, faculty] = await Promise.all([
          getActiveCategories().catch(() => []),
          getHodFaculty().catch(() => []),
        ]);
        setCategories(cats);
        setFacultyList(faculty);
      }
    } catch (err) {
      setError(formatApiError(err, 'Failed to load complaint details.'));
      setComplaint(null);
    } finally {
      setLoading(false);
    }
  }, [complaintId, user?.role]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const handleRefreshAfterMutation = async () => {
    await Promise.all([loadDetail(), refreshUnreadCount()]);
  };

  const backHref = user ? getDefaultRouteForRole(user.role) : '/';

  if (loading) {
    return <LoadingState message="Loading complaint details..." />;
  }

  if (error || !complaint) {
    return (
      <div className="stack-md">
        <AlertBanner
          variant="error"
          title="Unable to Open Complaint"
          message={error ?? 'Complaint not found.'}
          actions={
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate(backHref)}
            >
              Return to Dashboard
            </button>
          }
        />
      </div>
    );
  }

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <div className="inline-wrap" style={{ marginBottom: '0.5rem' }}>
            <span className="mono" style={{ fontWeight: 700 }}>
              {complaint.ticketRef}
            </span>
            <StatusBadge status={complaint.status} />
            <PriorityBadge priority={complaint.priority} />
          </div>
          <h1 className="page-title">{complaint.subject}</h1>
          <p className="page-subtitle">
            {complaint.department.code} — {complaint.department.name} · {complaint.category.name}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => onNavigate(backHref)}
        >
          Back to Queue
        </button>
      </div>

      <div className="detail-layout">
        <div className="stack-lg">
          <section className="card stack-md" aria-labelledby="complaint-details-heading">
            <h2 id="complaint-details-heading" className="card-title">
              Complaint Details
            </h2>

            <dl className="meta-list">
              <div className="meta-item">
                <dt>Submitted By</dt>
                <dd>{complaint.createdBy.displayName}</dd>
              </div>
              <div className="meta-item">
                <dt>Assigned Faculty</dt>
                <dd>
                  {complaint.assignedTo ? complaint.assignedTo.displayName : 'Unassigned'}
                </dd>
              </div>
              <div className="meta-item">
                <dt>Created At</dt>
                <dd>{formatDateTime(complaint.createdAt)}</dd>
              </div>
              <div className="meta-item">
                <dt>Last Updated</dt>
                <dd>{formatDateTime(complaint.updatedAt)}</dd>
              </div>
              <div className="meta-item">
                <dt>Resolved At</dt>
                <dd>{formatDateTime(complaint.resolvedAt)}</dd>
              </div>
              <div className="meta-item">
                <dt>Category</dt>
                <dd>{complaint.category.name}</dd>
              </div>
            </dl>

            <div className="stack-sm">
              <h3 style={{ fontSize: '1rem', margin: 0 }}>Description</h3>
              <p className="complaint-description">{complaint.description}</p>
            </div>
          </section>

          <CommentThread comments={complaint.comments} />

          {user && user.role !== 'admin' ? (
            <CommentForm
              complaintId={complaint.id}
              complaintStatus={complaint.status}
              userRole={user.role}
              onCommentAdded={handleRefreshAfterMutation}
            />
          ) : null}
        </div>

        <aside className="stack-lg" aria-label="Complaint actions and history">
          {user && user.role !== 'admin' ? (
            <StatusTransitionPanel
              complaint={complaint}
              userRole={user.role}
              onStatusUpdated={handleRefreshAfterMutation}
            />
          ) : null}

          {user?.role === 'hod' ? (
            <>
              <HodAssignPanel
                complaint={complaint}
                facultyList={facultyList}
                onAssigned={handleRefreshAfterMutation}
              />
              <HodTriagePanel
                complaint={complaint}
                categories={categories}
                onUpdated={handleRefreshAfterMutation}
              />
            </>
          ) : null}

          <ComplaintTimeline history={complaint.statusHistory} />
        </aside>
      </div>
    </div>
  );
}
