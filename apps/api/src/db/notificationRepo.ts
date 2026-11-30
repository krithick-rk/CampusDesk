import crypto from 'node:crypto';
import type {
  NotificationDto,
  NotificationsQuery,
  NotificationType,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';

interface NotificationRow {
  id: string;
  type: NotificationType;
  resource_id: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

function mapNotification(row: NotificationRow): NotificationDto {
  return {
    id: row.id,
    type: row.type,
    resourceId: row.resource_id,
    message: row.message,
    readAt: row.read_at,
    createdAt: row.created_at,
  };
}

export function createNotification(
  db: DatabaseHandle,
  params: {
    userId: string;
    type: NotificationType;
    resourceId: string;
    message: string;
    createdAt: string;
  },
): string {
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO notifications (id, user_id, type, resource_id, message, read_at, created_at)
    VALUES (?, ?, ?, ?, ?, NULL, ?)
  `).run(id, params.userId, params.type, params.resourceId, params.message, params.createdAt);
  return id;
}

export function listNotificationsForUser(
  db: DatabaseHandle,
  userId: string,
  query: NotificationsQuery,
): { items: NotificationDto[]; total: number } {
  const unreadFlag = query.unreadOnly === true ? 1 : 0;
  const offset = (query.page - 1) * query.limit;

  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM notifications
      WHERE user_id = ?
        AND (? = 0 OR read_at IS NULL)
    `)
    .get(userId, unreadFlag) as { total: number };

  const rows = db
    .prepare(`
      SELECT id, type, resource_id, message, read_at, created_at
      FROM notifications
      WHERE user_id = ?
        AND (? = 0 OR read_at IS NULL)
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `)
    .all(userId, unreadFlag, query.limit, offset) as NotificationRow[];

  return {
    items: rows.map(mapNotification),
    total: countRow.total,
  };
}

export function markNotificationReadForUser(
  db: DatabaseHandle,
  notificationId: string,
  userId: string,
  nowIso: string,
): NotificationDto | null {
  const result = db
    .prepare(`
      UPDATE notifications
      SET read_at = COALESCE(read_at, ?)
      WHERE id = ? AND user_id = ?
    `)
    .run(nowIso, notificationId, userId);

  if (result.changes === 0) {
    return null;
  }

  const row = db
    .prepare(`
      SELECT id, type, resource_id, message, read_at, created_at
      FROM notifications
      WHERE id = ? AND user_id = ?
      LIMIT 1
    `)
    .get(notificationId, userId) as NotificationRow | undefined;

  return row ? mapNotification(row) : null;
}
