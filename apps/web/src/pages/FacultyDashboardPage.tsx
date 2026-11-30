import { useCallback, useEffect, useState } from 'react';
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

export function FacultyDashboardPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const [filters, setFilters] = useState<ComplaintListFilters>({
    sortBy: 'priority',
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
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const loadQueue = useCallback(async (activeFilters: ComplaintListFilters) => {
    setLoading(true);
    setError(null);
    try {
      const result = await listComplaints(activeFilters);
      setItems(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load assigned complaints.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadQueue(filters);
  }, [filters, loadQueue]);

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Faculty Assigned Queue</h1>
          <p className="page-subtitle">
            Review assigned department complaints, record internal staff notes, and resolve cases.
          </p>
        </div>
      </div>

      <ComplaintFilters
        filters={filters}
        categories={categories}
        onApply={setFilters}
        disabled={loading}
      />

      {error ? <AlertBanner variant="error" message={error} /> : null}

      {loading ? (
        <LoadingState message="Loading assigned complaints..." />
      ) : (
        <div className="stack-md">
          <p className="text-muted" role="status" aria-live="polite" style={{ margin: 0 }}>
            Showing {items.length} assigned complaint{items.length === 1 ? '' : 's'}
            {pagination ? ` (${pagination.total} total)` : ''}.
          </p>
          <ComplaintList
            items={items}
            onOpenComplaint={(id) => onNavigate(`/complaints/${id}`)}
            emptyMessage="No complaints are currently assigned to you."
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
