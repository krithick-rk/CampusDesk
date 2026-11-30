import { Router, type Request, type RequestHandler, type Response } from 'express';
import {
  notificationsQuerySchema,
  type NotificationsQuery,
} from '@campusdesk/shared';
import type { DatabaseHandle } from '../../db/connection.js';
import {
  listNotificationsForUser,
  markNotificationReadForUser,
} from '../../db/notificationRepo.js';
import { validateQuery, validateUuidParam } from '../../middleware/validate.js';
import { buildPaginationMeta, sendError, sendSuccess } from '../../utils/http.js';

export interface NotificationsRouterDeps {
  db: DatabaseHandle;
  now: () => number;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createNotificationsRouter(deps: NotificationsRouterDeps): Router {
  const router = Router();

  router.get(
    '/notifications',
    deps.authenticate,
    validateQuery(notificationsQuerySchema),
    (req: Request, res: Response) => {
      const query = req.validatedQuery as NotificationsQuery;
      const result = listNotificationsForUser(deps.db, req.user!.id, query);
      sendSuccess(
        res,
        200,
        req.requestId,
        { items: result.items },
        buildPaginationMeta(query.page, query.limit, result.total),
      );
    },
  );

  router.patch(
    '/notifications/:id/read',
    deps.authenticate,
    deps.csrf,
    validateUuidParam('id'),
    (req: Request, res: Response) => {
      const notificationId = req.validatedParams!.id!;
      const nowIso = new Date(deps.now()).toISOString();
      const updated = markNotificationReadForUser(
        deps.db,
        notificationId,
        req.user!.id,
        nowIso,
      );

      if (!updated) {
        sendError(res, req.requestId, 'NOT_FOUND', 'Notification not found.');
        return;
      }

      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  return router;
}
