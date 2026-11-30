import { useState, type FormEvent } from 'react';
import {
  COMPLAINT_PRIORITIES,
  COMPLAINT_SORT_FIELDS,
  COMPLAINT_STATUSES,
  SORT_ORDERS,
  type CategorySummaryDto,
  type ComplaintPriority,
  type ComplaintSortField,
  type ComplaintStatus,
  type SortOrder,
} from '@campusdesk/shared';
import type { ComplaintListFilters } from '../../api/complaints.js';
import { formatPriorityLabel, formatStatusLabel } from '../common/formatters.js';

export interface ComplaintFiltersProps {
  filters: ComplaintListFilters;
  categories: CategorySummaryDto[];
  onApply: (next: ComplaintListFilters) => void;
  disabled?: boolean;
}

const SORT_FIELD_LABELS: Record<ComplaintSortField, string> = {
  createdAt: 'Created Date',
  updatedAt: 'Last Updated',
  priority: 'Priority',
  status: 'Status',
};

export function ComplaintFilters({
  filters,
  categories,
  onApply,
  disabled,
}: ComplaintFiltersProps) {
  const [q, setQ] = useState(filters.q ?? '');
  const [status, setStatus] = useState<string>(filters.status ?? '');
  const [priority, setPriority] = useState<string>(filters.priority ?? '');
  const [categoryId, setCategoryId] = useState<string>(filters.categoryId ?? '');
  const [sortBy, setSortBy] = useState<ComplaintSortField>(filters.sortBy ?? 'createdAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>(filters.sortOrder ?? 'desc');

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedQ = q.trim();
    onApply({
      q: trimmedQ || undefined,
      status: status ? (status as ComplaintStatus) : undefined,
      priority: priority ? (priority as ComplaintPriority) : undefined,
      categoryId: categoryId || undefined,
      sortBy,
      sortOrder,
      page: 1,
      limit: filters.limit ?? 20,
    });
  };

  const handleReset = () => {
    setQ('');
    setStatus('');
    setPriority('');
    setCategoryId('');
    setSortBy('createdAt');
    setSortOrder('desc');
    onApply({
      sortBy: 'createdAt',
      sortOrder: 'desc',
      page: 1,
      limit: filters.limit ?? 20,
    });
  };

  return (
    <form className="card stack-md" onSubmit={handleSubmit} aria-label="Filter complaints">
      <div className="form-grid form-grid-3">
        <div className="field">
          <label className="field-label" htmlFor="filter-q">
            Search Subject or Ticket Ref
          </label>
          <input
            id="filter-q"
            type="search"
            className="input"
            maxLength={100}
            placeholder="e.g. CD-2026-0001 or Lab"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            disabled={disabled}
          />
        </div>

        <div className="field">
          <label className="field-label" htmlFor="filter-status">
            Status
          </label>
          <select
            id="filter-status"
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            disabled={disabled}
          >
            <option value="">All Statuses</option>
            {COMPLAINT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {formatStatusLabel(s)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="filter-priority">
            Priority
          </label>
          <select
            id="filter-priority"
            className="select"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            disabled={disabled}
          >
            <option value="">All Priorities</option>
            {COMPLAINT_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {formatPriorityLabel(p)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="filter-category">
            Category
          </label>
          <select
            id="filter-category"
            className="select"
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            disabled={disabled}
          >
            <option value="">All Categories</option>
            {categories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="filter-sort-by">
            Sort By
          </label>
          <select
            id="filter-sort-by"
            className="select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as ComplaintSortField)}
            disabled={disabled}
          >
            {COMPLAINT_SORT_FIELDS.map((field) => (
              <option key={field} value={field}>
                {SORT_FIELD_LABELS[field]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="field-label" htmlFor="filter-sort-order">
            Sort Order
          </label>
          <select
            id="filter-sort-order"
            className="select"
            value={sortOrder}
            onChange={(e) => setSortOrder(e.target.value as SortOrder)}
            disabled={disabled}
          >
            {SORT_ORDERS.map((order) => (
              <option key={order} value={order}>
                {order === 'desc' ? 'Descending (Newest First)' : 'Ascending (Oldest First)'}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="inline-wrap">
        <button type="submit" className="btn btn-primary btn-sm" disabled={disabled}>
          Apply Filters
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={handleReset}
          disabled={disabled}
        >
          Reset
        </button>
      </div>
    </form>
  );
}
