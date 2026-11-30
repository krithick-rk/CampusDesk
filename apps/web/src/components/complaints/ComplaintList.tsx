import type { MouseEvent } from 'react';
import type { ComplaintSummaryDto } from '@campusdesk/shared';
import { formatDateTime } from '../common/formatters.js';
import { PriorityBadge, StatusBadge } from '../common/StatusBadge.js';

export interface ComplaintListProps {
  items: ComplaintSummaryDto[];
  onOpenComplaint: (id: string) => void;
  getHref?: (id: string) => string;
  emptyMessage?: string;
}

export function ComplaintList({
  items,
  onOpenComplaint,
  getHref = (id) => `/complaints/${id}`,
  emptyMessage = 'No complaints matched the current filters.',
}: ComplaintListProps) {
  if (items.length === 0) {
    return (
      <div className="card" role="status" aria-live="polite">
        <p className="text-muted" style={{ margin: 0 }}>
          {emptyMessage}
        </p>
      </div>
    );
  }

  const handleLinkClick = (id: string) => (event: MouseEvent<HTMLAnchorElement>) => {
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
    onOpenComplaint(id);
  };

  return (
    <div>
      {/* Mobile-first stacked cards */}
      <div className="complaint-cards-mobile">
        {items.map((item) => {
          const href = getHref(item.id);
          return (
            <article key={item.id} className="card stack-sm">
              <div className="inline-wrap" style={{ justifyContent: 'space-between' }}>
                <span className="mono" style={{ fontWeight: 700 }}>
                  {item.ticketRef}
                </span>
                <div className="inline-wrap">
                  <StatusBadge status={item.status} />
                  <PriorityBadge priority={item.priority} />
                </div>
              </div>
              <h3 style={{ fontSize: '1.05rem', margin: 0 }}>
                <a href={href} onClick={handleLinkClick(item.id)}>
                  {item.subject}
                </a>
              </h3>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                {item.department.code} · {item.category.name} ·{' '}
                {item.assignedTo ? `Assigned to ${item.assignedTo.displayName}` : 'Unassigned'}
              </p>
              <p className="text-muted" style={{ margin: 0, fontSize: '0.8125rem' }}>
                Updated {formatDateTime(item.updatedAt)}
              </p>
            </article>
          );
        })}
      </div>

      {/* Desktop accessible table */}
      <div className="card complaint-table-desktop">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Ticket Ref</th>
                <th scope="col">Subject</th>
                <th scope="col">Department</th>
                <th scope="col">Category</th>
                <th scope="col">Status</th>
                <th scope="col">Priority</th>
                <th scope="col">Assigned To</th>
                <th scope="col">Updated</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const href = getHref(item.id);
                return (
                  <tr key={item.id}>
                    <td className="mono">{item.ticketRef}</td>
                    <td>
                      <a href={href} onClick={handleLinkClick(item.id)}>
                        {item.subject}
                      </a>
                    </td>
                    <td>{item.department.code}</td>
                    <td>{item.category.name}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td>
                      <PriorityBadge priority={item.priority} />
                    </td>
                    <td>{item.assignedTo ? item.assignedTo.displayName : 'Unassigned'}</td>
                    <td>{formatDateTime(item.updatedAt)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
