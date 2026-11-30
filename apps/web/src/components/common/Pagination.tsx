import type { PaginationMeta } from '@campusdesk/shared';

export interface PaginationProps {
  pagination: PaginationMeta | undefined;
  onPageChange: (nextPage: number) => void;
  disabled?: boolean;
}

export function Pagination({ pagination, onPageChange, disabled }: PaginationProps) {
  if (!pagination || pagination.totalPages <= 1) {
    return null;
  }

  const { page, totalPages, total } = pagination;

  return (
    <nav className="pagination" aria-label="Pagination">
      <p className="text-muted" style={{ margin: 0 }}>
        Page {page} of {totalPages} ({total} total)
      </p>
      <div className="inline-wrap">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          Previous
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          disabled={disabled || page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          Next
        </button>
      </div>
    </nav>
  );
}
