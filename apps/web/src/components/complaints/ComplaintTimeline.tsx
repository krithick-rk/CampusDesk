import type { StatusHistoryDto } from '@campusdesk/shared';
import { formatDateTime, formatStatusLabel } from '../common/formatters.js';

export function ComplaintTimeline({ history }: { history: StatusHistoryDto[] }) {
  return (
    <section className="card stack-md" aria-labelledby="timeline-heading">
      <h2 id="timeline-heading" className="card-title">
        Status History
      </h2>
      {history.length === 0 ? (
        <p className="text-muted" style={{ margin: 0 }}>
          No status history recorded.
        </p>
      ) : (
        <ol className="timeline-list">
          {history.map((entry) => (
            <li key={entry.id} className="timeline-item">
              <div className="stack-sm">
                <p style={{ margin: 0, fontWeight: 600 }}>
                  {entry.oldStatus ? formatStatusLabel(entry.oldStatus) : 'New'} →{' '}
                  {formatStatusLabel(entry.newStatus)}
                </p>
                <p className="text-muted" style={{ margin: 0, fontSize: '0.875rem' }}>
                  By {entry.changedBy.displayName} · {formatDateTime(entry.createdAt)}
                </p>
                {entry.reason ? (
                  <p style={{ margin: 0, fontSize: '0.9375rem' }}>Reason: {entry.reason}</p>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
