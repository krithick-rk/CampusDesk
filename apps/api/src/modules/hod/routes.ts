import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { DatabaseHandle } from '../../db/connection.js';
import {
  getHodMetricsForDepartment,
  listActiveFacultyInDepartment,
} from '../../db/hodRepo.js';
import { createRequireRolesMiddleware } from '../../middleware/authorize.js';
import { sendError, sendSuccess } from '../../utils/http.js';

export function createHodRouter(
  db: DatabaseHandle,
  now: () => number,
  authenticate: RequestHandler,
): Router {
  const router = Router();
  const requireHod = createRequireRolesMiddleware(db, now, 'hod');

  router.get(
    '/hod/faculty',
    authenticate,
    requireHod,
    (req: Request, res: Response) => {
      const departmentId = req.user!.departmentId;
      if (!departmentId) {
        sendError(res, req.requestId, 'FORBIDDEN', 'HOD department scope missing.');
        return;
      }

      const items = listActiveFacultyInDepartment(db, departmentId);
      sendSuccess(res, 200, req.requestId, { items });
    },
  );

  router.get(
    '/hod/metrics',
    authenticate,
    requireHod,
    (req: Request, res: Response) => {
      const departmentId = req.user!.departmentId;
      if (!departmentId) {
        sendError(res, req.requestId, 'FORBIDDEN', 'HOD department scope missing.');
        return;
      }

      const metrics = getHodMetricsForDepartment(db, departmentId);
      sendSuccess(res, 200, req.requestId, metrics);
    },
  );

  return router;
}
