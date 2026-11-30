import { z } from 'zod';
import { booleanQueryParamSchema, positiveIntQueryParamSchema } from './common.js';

/**
 * GET /api/notifications (docs/API_CONTRACT.md §5.1)
 */
export const notificationsQuerySchema = z.strictObject({
  page: positiveIntQueryParamSchema(1),
  limit: positiveIntQueryParamSchema(20, 50),
  unreadOnly: booleanQueryParamSchema.optional(),
});

export type NotificationsQuery = z.infer<typeof notificationsQuerySchema>;
