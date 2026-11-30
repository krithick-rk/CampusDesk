import { useCallback, useEffect, useState } from 'react';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_STATUSES,
  type CategorySummaryDto,
  type ComplaintSummaryDto,
  type HodMetricsDto,
  type PaginationMeta,
} from '@campusdesk/shared';
import { listComplaints, type ComplaintListFilters } from '../api/complaints.js';
import { getActiveCategories } from '../api/directories.js';
import { formatApiError } from '../api/errors.js';
import { getHodMetrics } from '../api/hod.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { formatPriorityLabel, formatStatusLabel } from '../components/common/formatters.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { Pagination } from '../components/common/Pagination.js';
import { ComplaintFilters } from '../components/complaints/ComplaintFilters.js';
import { ComplaintList } from '../components/complaints/ComplaintList.js';

export function HodDashboardPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const [filters, setFilters] = useState<ComplaintListFilters>({
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 20,
  });
  const [metrics, setMetrics] = useState<HodMetricsDto | null>(null);
  const [metricsError, setMetricsError] = useState<string | null>(null);
  const [items, setItems] = useState<ComplaintSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategorySummaryDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>(undefined);
  const [loadingQueue, setLoadingQueue] = useState(true);
  const [queueError, setQueueError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getActiveCategories()
      .then((cats) => {
        if (active) {
          setCategories(cats);
        }
      })
      .catch(() => {});

    getHodMetrics()
      .then((m) => {
        if (active) {
          setMetrics(m);
        }
      })
      .catch((err) => {
        if (active) {
          setMetricsError(formatApiError(err, 'Failed to load department metrics.'));
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const loadQueue = useCallback(async (activeFilters: ComplaintListFilters) => {
    setLoadingQueue(true);
    setQueueError(null);
    try {
      const result = await listComplaints(activeFilters);
      setItems(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setQueueError(formatApiError(err, 'Failed to load department queue.'));
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue(filters);
  }, [filters, loadQueue]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Department Oversight Queue</h1>
          <p className="page-subtitle">
            Monitor department grievance metrics, triage complaints, and assign faculty.
          </p>
        </div>
      </div>

      {metricsError ? <AlertBanner variant="error" message={metricsError} /> : null}

      {metrics ? (
        <section aria-labelledby="hod-metrics-heading" className="stack-md">
          <h2 id="hod-metrics-heading" className="visually-hidden">
            Department Metrics
          </h2>
          <div className="grid-metrics">
            <div className="metric-card">
              <p className="metric-label">Total Complaints</p>
              <p className="metric-value">{metrics.totalComplaints}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Open Backlog</p>
              <p className="metric-value">{metrics.openBacklog}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Submitted / Unassigned</p>
              <p className="metric-value">{metrics.byStatus.submitted}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">Avg Resolution (hrs)</p>
              <p className="metric-value">
                {metrics.averageResolutionHours !== null
                  ? metrics.averageResolutionHours.toFixed(1)
                  : 'N/A'}
              </p>
            </div>
          </div>

          <div className="grid-two-col">
            <div className="card stack-sm">
              <h3 className="card-title" style={{ marginBottom: 0 }}>
                By Status
              </h3>
              <div className="inline-wrap">
                {COMPLAINT_STATUSES.map((s) => (
                  <span key={s} className="badge badge-neutral">
                    {formatStatusLabel(s)}: {metrics.byStatus[s]}
                  </span>
                ))}
              </div>
            </div>
            <div className="card stack-sm">
              <h3 className="card-title" style={{ marginBottom: 0 }}>
                By Priority
              </h3>
              <div className="inline-wrap">
                {COMPLAINT_PRIORITIES.map((p) => (
                  <span key={p} className="badge badge-neutral">
                    {formatPriorityLabel(p)}: {metrics.byPriority[p]}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <ComplaintFilters
        filters={filters}
        categories={categories}
        onApply={setFilters}
        disabled={loadingQueue}
      />

      {queueError ? <AlertBanner variant="error" message={queueError} /> : null}

      {loadingQueue ? (
        <LoadingState message="Loading department queue..." />
      ) : (
        <div className="stack-md">
          <p className="text-muted" role="status" aria-live="polite" style={{ margin: 0 }}>
            Showing {items.length} department complaint{items.length === 1 ? '' : 's'}
            {pagination ? ` (${pagination.total} total)` : ''}.
          </p>
          <ComplaintList
            items={items}
            onOpenComplaint={(id) => onNavigate(`/complaints/${id}`)}
            emptyMessage="No complaints found in your department."
          />
          <Pagination
            pagination={pagination}
            onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
            disabled={loadingQueue}
          />
        </div>
      )}
    </div>
  );
}
