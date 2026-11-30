import { Router, type Request, type RequestHandler, type Response } from 'express';
import {
  assignComplaintSchema,
  canRoleRequestTargetStatus,
  complaintListQuerySchema,
  createCommentSchema,
  createComplaintSchema,
  isDirectAssignedStatusPayload,
  transitionStatusSchema,
  updateComplaintMetadataSchema,
  type AssignComplaintInput,
  type ComplaintListQuery,
  type CreateCommentInput,
  type CreateComplaintInput,
  type TransitionStatusInput,
  type UpdateComplaintMetadataInput,
} from '@campusdesk/shared';
import { recordBestEffortAudit } from '../../db/auditRepo.js';
import {
  findScopedComplaintRow,
  hydrateComplaintDetail,
  listScopedComplaints,
} from '../../db/complaintRepo.js';
import type { DatabaseHandle } from '../../db/connection.js';
import {
  createRejectAdminRoutineComplaintsMiddleware,
  createRequireRolesMiddleware,
} from '../../middleware/authorize.js';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import { buildPaginationMeta, sendError, sendSuccess } from '../../utils/http.js';
import {
  addCommentService,
  assignComplaintService,
  createComplaintService,
  transitionStatusService,
  updateMetadataService,
} from './service.js';

export interface ComplaintsRouterDeps {
  db: DatabaseHandle;
  now: () => number;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createComplaintsRouter(deps: ComplaintsRouterDeps): Router {
  const router = Router();
  const rejectAdminRoutine = createRejectAdminRoutineComplaintsMiddleware(
    deps.db,
    deps.now,
  );
  const requireStudent = createRequireRolesMiddleware(deps.db, deps.now, 'student');
  const requireHod = createRequireRolesMiddleware(deps.db, deps.now, 'hod');
  const requireComplaintParticipants = createRequireRolesMiddleware(
    deps.db,
    deps.now,
    'student',
    'faculty',
    'hod',
  );

  // 3.1 POST /api/complaints
  router.post(
    '/complaints',
    deps.authenticate,
    deps.csrf,
    requireStudent,
    validateBody(createComplaintSchema),
    (req: Request, res: Response) => {
      const input = req.validatedBody as CreateComplaintInput;
      const created = createComplaintService(
        deps.db,
        req.user!,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 201, req.requestId, created);
    },
  );

  // 3.2 GET /api/complaints
  router.get(
    '/complaints',
    deps.authenticate,
    rejectAdminRoutine,
    validateQuery(complaintListQuerySchema),
    (req: Request, res: Response) => {
      const query = req.validatedQuery as ComplaintListQuery;
      const actor = req.user!;
      const result = listScopedComplaints(
        deps.db,
        {
          id: actor.id,
          role: actor.role as 'student' | 'faculty' | 'hod',
          departmentId: actor.departmentId,
        },
        query,
      );

      sendSuccess(
        res,
        200,
        req.requestId,
        { items: result.items },
        buildPaginationMeta(query.page, query.limit, result.total),
      );
    },
  );

  // 3.3 GET /api/complaints/:id
  router.get(
    '/complaints/:id',
    deps.authenticate,
    rejectAdminRoutine,
    validateUuidParam('id'),
    (req: Request, res: Response) => {
      const complaintId = req.validatedParams!.id!;
      const actor = req.user!;

      const row = findScopedComplaintRow(deps.db, complaintId, {
        id: actor.id,
        role: actor.role as 'student' | 'faculty' | 'hod',
        departmentId: actor.departmentId,
      });

      if (!row) {
        sendError(res, req.requestId, 'NOT_FOUND', 'Complaint not found.');
        return;
      }

      const detail = hydrateComplaintDetail(
        deps.db,
        row,
        actor.role !== 'student',
      );
      sendSuccess(res, 200, req.requestId, detail);
    },
  );

  // 3.4 POST /api/complaints/:id/comments
  router.post(
    '/complaints/:id/comments',
    deps.authenticate,
    deps.csrf,
    requireComplaintParticipants,
    validateUuidParam('id'),
    validateBody(createCommentSchema),
    (req: Request, res: Response) => {
      const actor = req.user!;
      const complaintId = req.validatedParams!.id!;
      const input = req.validatedBody as CreateCommentInput;

      if (actor.role === 'student' && input.visibility === 'internal_staff') {
        recordBestEffortAudit(deps.db, {
          actorUserId: actor.id,
          action: 'UNAUTHORIZED_ACCESS_DENIED',
          targetType: 'complaint',
          targetId: complaintId,
          requestId: req.requestId,
          outcome: 'DENIED',
          metadataMinimized: { reason: 'student_internal_staff_comment_denied' },
          createdAt: new Date(deps.now()).toISOString(),
        });
        sendError(
          res,
          req.requestId,
          'FORBIDDEN',
          'Students cannot post internal staff notes.',
        );
        return;
      }

      const comment = addCommentService(
        deps.db,
        actor,
        complaintId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 201, req.requestId, comment);
    },
  );

  // 3.5 PATCH /api/complaints/:id
  router.patch(
    '/complaints/:id',
    deps.authenticate,
    deps.csrf,
    requireHod,
    validateUuidParam('id'),
    validateBody(updateComplaintMetadataSchema),
    (req: Request, res: Response) => {
      const complaintId = req.validatedParams!.id!;
      const input = req.validatedBody as UpdateComplaintMetadataInput;
      const updated = updateMetadataService(
        deps.db,
        req.user!,
        complaintId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  // 3.6 PATCH /api/complaints/:id/status
  router.patch(
    '/complaints/:id/status',
    deps.authenticate,
    deps.csrf,
    validateUuidParam('id'),
    (req: Request, res: Response, next) => {
      if (isDirectAssignedStatusPayload(req.body)) {
        sendError(
          res,
          req.requestId,
          'INVALID_STATE_TRANSITION',
          'Direct transition to "assigned" is not permitted via /status. Use POST /api/complaints/:id/assign.',
        );
        return;
      }
      next();
    },
    validateBody(transitionStatusSchema),
    (req: Request, res: Response) => {
      const actor = req.user!;
      const complaintId = req.validatedParams!.id!;
      const input = req.validatedBody as TransitionStatusInput;

      if (!canRoleRequestTargetStatus(actor.role, input.status)) {
        recordBestEffortAudit(deps.db, {
          actorUserId: actor.id,
          action: 'UNAUTHORIZED_ACCESS_DENIED',
          targetType: 'complaint',
          targetId: complaintId,
          requestId: req.requestId,
          outcome: 'DENIED',
          metadataMinimized: {
            role: actor.role,
            requestedStatus: input.status,
          },
          createdAt: new Date(deps.now()).toISOString(),
        });
        sendError(
          res,
          req.requestId,
          'FORBIDDEN',
          `Role "${actor.role}" is not permitted to transition complaints to "${input.status}".`,
        );
        return;
      }

      const updated = transitionStatusService(
        deps.db,
        actor,
        complaintId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  // 3.7 POST /api/complaints/:id/assign
  router.post(
    '/complaints/:id/assign',
    deps.authenticate,
    deps.csrf,
    requireHod,
    validateUuidParam('id'),
    validateBody(assignComplaintSchema),
    (req: Request, res: Response) => {
      const complaintId = req.validatedParams!.id!;
      const input = req.validatedBody as AssignComplaintInput;
      const assigned = assignComplaintService(
        deps.db,
        req.user!,
        complaintId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, assigned);
    },
  );

  return router;
}
