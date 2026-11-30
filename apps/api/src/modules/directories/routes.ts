import { Router, type Request, type RequestHandler, type Response } from 'express';
import type { DatabaseHandle } from '../../db/connection.js';
import {
  listActiveCategories,
  listActiveDepartments,
} from '../../db/directoryRepo.js';
import { sendSuccess } from '../../utils/http.js';

export function createDirectoriesRouter(
  db: DatabaseHandle,
  authenticate: RequestHandler,
): Router {
  const router = Router();

  router.get('/departments', authenticate, (req: Request, res: Response) => {
    const items = listActiveDepartments(db);
    sendSuccess(res, 200, req.requestId, { items });
  });

  router.get('/categories', authenticate, (req: Request, res: Response) => {
    const items = listActiveCategories(db);
    sendSuccess(res, 200, req.requestId, { items });
  });

  return router;
}
