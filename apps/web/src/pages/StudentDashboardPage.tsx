import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import type {
  CategorySummaryDto,
  ComplaintSummaryDto,
  PaginationMeta,
} from '@campusdesk/shared';
import { listComplaints, type ComplaintListFilters } from '../api/complaints.js';
import { getActiveCategories } from '../api/directories.js';
import { formatApiError } from '../api/errors.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { Pagination } from '../components/common/Pagination.js';
import { ComplaintFilters } from '../components/complaints/ComplaintFilters.js';
import { ComplaintList } from '../components/complaints/ComplaintList.js';

export function StudentDashboardPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const [filters, setFilters] = useState<ComplaintListFilters>({
    sortBy: 'createdAt',
    sortOrder: 'desc',
    page: 1,
    limit: 20,
  });
  const [items, setItems] = useState<ComplaintSummaryDto[]>([]);
  const [categories, setCategories] = useState<CategorySummaryDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getActiveCategories()
      .then((cats) => {
        if (active) {
          setCategories(cats);
        }
      })
      .catch(() => {
        // Non-fatal for filter dropdown.
      });
    return () => {
      active = false;
    };
  }, []);

  const loadComplaints = useCallback(async (activeFilters: ComplaintListFilters) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listComplaints(activeFilters);
      setItems(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load your complaints.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadComplaints(filters);
  }, [filters, loadComplaints]);

  const handleNewClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigate('/complaints/new');
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">My Complaints</h1>
          <p className="page-subtitle">
            Track submitted grievances, post replies, or close/reopen resolved cases.
          </p>
        </div>

        <a href="/complaints/new" className="btn btn-primary" onClick={handleNewClick}>
          Submit New Complaint
        </a>
      </div>

      <ComplaintFilters
        filters={filters}
        categories={categories}
        onApply={setFilters}
        disabled={loading}
      />

      {error ? <AlertBanner variant="error" message={error} /> : null}

      {loading ? (
        <LoadingState message="Loading your complaints..." />
      ) : (
        <div className="stack-md">
          <p className="text-muted" role="status" aria-live="polite" style={{ margin: 0 }}>
            Showing {items.length} complaint{items.length === 1 ? '' : 's'}
            {pagination ? ` (${pagination.total} total)` : ''}.
          </p>
          <ComplaintList
            items={items}
            onOpenComplaint={(id) => onNavigate(`/complaints/${id}`)}
            emptyMessage="You have not submitted any complaints matching these filters."
          />
          <Pagination
            pagination={pagination}
            onPageChange={(nextPage) => setFilters((prev) => ({ ...prev, page: nextPage }))}
            disabled={loading}
          />
        </div>
      )}
    </div>
  );
}
