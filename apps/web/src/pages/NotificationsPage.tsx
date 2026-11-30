import { useCallback, useEffect, useState, type MouseEvent } from 'react';
import type { NotificationDto, PaginationMeta } from '@campusdesk/shared';
import { formatApiError } from '../api/errors.js';
import { listNotifications, markNotificationRead } from '../api/notifications.js';
import { AlertBanner } from '../components/common/AlertBanner.js';
import {
  formatDateTime,
  formatNotificationTypeLabel,
} from '../components/common/formatters.js';
import { LoadingState } from '../components/common/LoadingState.js';
import { Pagination } from '../components/common/Pagination.js';
import { useAuth } from '../context/AuthContext.js';

export function NotificationsPage({ onNavigate }: { onNavigate: (to: string) => void }) {
  const { user, refreshUnreadCount } = useAuth();
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<NotificationDto[]>([]);
  const [pagination, setPagination] = useState<PaginationMeta | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [markingId, setMarkingId] = useState<string | null>(null);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await listNotifications({
        unreadOnly: unreadOnly ? true : undefined,
        page,
        limit: 20,
      });
      setItems(result.items);
      setPagination(result.pagination);
    } catch (err) {
      setError(formatApiError(err, 'Failed to load notifications.'));
    } finally {
      setLoading(false);
    }
  }, [page, unreadOnly]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    setActionError(null);
    setMarkingId(id);
    try {
      const updated = await markNotificationRead(id);
      setItems((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, readAt: updated.readAt ?? new Date().toISOString() }
            : item,
        ),
      );
      await refreshUnreadCount();
      if (unreadOnly) {
        await loadNotifications();
      }
    } catch (err) {
      setActionError(formatApiError(err, 'Failed to mark notification as read.'));
    } finally {
      setMarkingId(null);
    }
  };

  const getTicketHref = (resourceId: string): string => {
    if (user?.role === 'admin') {
      return `/admin/support/${resourceId}`;
    }
    return `/complaints/${resourceId}`;
  };

  const handleTicketLink = (href: string) => (event: MouseEvent<HTMLAnchorElement>) => {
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
    onNavigate(href);
  };

  return (
    <div className="stack-lg">
      <div className="page-header">
        <div>
          <h1 className="page-title">Notifications</h1>
          <p className="page-subtitle">Updates on your complaints, assignments, and comments.</p>
        </div>

        <label className="checkbox-row card" style={{ padding: '0.5rem 0.9rem' }}>
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
          />
          <span>Unread only</span>
        </label>
      </div>

      {error ? <AlertBanner variant="error" message={error} /> : null}
      {actionError ? <AlertBanner variant="error" message={actionError} /> : null}

      {loading ? (
        <LoadingState message="Loading notifications..." />
      ) : items.length === 0 ? (
        <div className="card" role="status" aria-live="polite">
          <p className="text-muted" style={{ margin: 0 }}>
            {unreadOnly ? 'You have no unread notifications.' : 'No notifications found.'}
          </p>
        </div>
      ) : (
        <div className="stack-md">
          {items.map((item) => {
            const isUnread = item.readAt === null;
            const ticketHref = getTicketHref(item.resourceId);
            return (
              <article
                key={item.id}
                className={`card stack-sm ${isUnread ? 'notification-unread' : ''}`}
              >
                <div className="inline-wrap" style={{ justifyContent: 'space-between' }}>
                  <div className="inline-wrap">
                    <span className={`badge ${isUnread ? 'badge-info' : 'badge-neutral'}`}>
                      {isUnread ? 'Unread' : 'Read'}
                    </span>
                    <span className="badge badge-neutral">
                      {formatNotificationTypeLabel(item.type)}
                    </span>
                  </div>
                  <span className="text-muted" style={{ fontSize: '0.8125rem' }}>
                    {formatDateTime(item.createdAt)}
                  </span>
                </div>

                <p style={{ margin: 0 }}>{item.message}</p>

                <div className="inline-wrap">
                  <a
                    href={ticketHref}
                    onClick={handleTicketLink(ticketHref)}
                    className="btn btn-secondary btn-sm"
                  >
                    {user?.role === 'admin' ? 'Inspect in Support Access' : 'View Complaint'}
                  </a>
                  {isUnread ? (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={markingId === item.id}
                      onClick={() => void handleMarkRead(item.id)}
                    >
                      {markingId === item.id ? 'Marking...' : 'Mark as read'}
                    </button>
                  ) : null}
                </div>
              </article>
            );
          })}
          <Pagination pagination={pagination} onPageChange={setPage} disabled={loading} />
        </div>
      )}
    </div>
  );
}
