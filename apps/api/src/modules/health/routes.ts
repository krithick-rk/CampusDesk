import { Router, type Request, type Response } from 'express';
import type { HealthResponseData } from '@campusdesk/shared';
import { sendSuccess } from '../../utils/http.js';

export function createHealthRouter(): Router {
  const router = Router();

  router.get('/health', (req: Request, res: Response) => {
    const data: HealthResponseData = {
      status: 'ok',
      mode: 'secure',
    };
    sendSuccess(res, 200, req.requestId, data);
  });

  return router;
}
