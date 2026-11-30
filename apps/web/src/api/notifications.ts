import type { NotificationDto } from '@campusdesk/shared';
import { apiRequest, buildQueryString } from './client.js';
import type { PaginatedItems } from './complaints.js';

export interface NotificationFilter {
  unreadOnly?: boolean | undefined;
  page?: number | undefined;
  limit?: number | undefined;
}

export async function listNotifications(
  filters: NotificationFilter = {},
): Promise<PaginatedItems<NotificationDto>> {
  const qs = buildQueryString({
    unreadOnly: filters.unreadOnly,
    page: filters.page,
    limit: filters.limit,
  });
  const result = await apiRequest<{ items: NotificationDto[] }>(`/api/notifications${qs}`);
  return {
    items: result.data.items,
    pagination: result.pagination,
  };
}

export async function markNotificationRead(id: string): Promise<NotificationDto> {
  const result = await apiRequest<NotificationDto>(
    `/api/notifications/${encodeURIComponent(id)}/read`,
    {
      method: 'PATCH',
      body: {},
    },
  );
  return result.data;
}
