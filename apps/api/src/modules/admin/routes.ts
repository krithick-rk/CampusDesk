import { Router, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import {
  adminUsersQuerySchema,
  auditEventsQuerySchema,
  createCategorySchema,
  createDepartmentSchema,
  createUserSchema,
  supportAccessQuerySchema,
  supportComplaintListQuerySchema,
  updateCategorySchema,
  updateDepartmentSchema,
  updateUserSchema,
  type AdminUsersQuery,
  type AuditEventsQuery,
  type CreateCategoryInput,
  type CreateDepartmentInput,
  type CreateUserInput,
  type SupportAccessQuery,
  type SupportComplaintListQuery,
  type UpdateCategoryInput,
  type UpdateDepartmentInput,
  type UpdateUserInput,
} from '@campusdesk/shared';
import { getAdminMetrics, listUsers } from '../../db/adminRepo.js';
import { listAuditEvents, recordBestEffortAudit } from '../../db/auditRepo.js';
import type { DatabaseHandle } from '../../db/connection.js';
import { listAllCategories, listAllDepartments } from '../../db/directoryRepo.js';
import { createRequireRolesMiddleware } from '../../middleware/authorize.js';
import {
  validateBody,
  validateQuery,
  validateUuidParam,
} from '../../middleware/validate.js';
import { buildPaginationMeta, sendError, sendSuccess } from '../../utils/http.js';
import {
  createCategoryService,
  createDepartmentService,
  createUserService,
  listSupportComplaintsService,
  updateCategoryService,
  updateDepartmentService,
  updateUserService,
  viewSupportComplaintService,
} from './service.js';

export interface AdminRouterDeps {
  db: DatabaseHandle;
  now: () => number;
  authenticate: RequestHandler;
  csrf: RequestHandler;
}

export function createAdminRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const requireAdmin = createRequireRolesMiddleware(deps.db, deps.now, 'admin');

  function requireSupportAccess(req: Request, res: Response, next: NextFunction): void {
    if (!req.user?.supportAccessEnabled) {
      recordBestEffortAudit(deps.db, {
        actorUserId: req.user?.id ?? null,
        action: 'ADMIN_SUPPORT_ACCESS_DENIED',
        targetType: 'complaint',
        targetId: typeof req.params.id === 'string' ? req.params.id : null,
        requestId: req.requestId,
        outcome: 'DENIED',
        metadataMinimized: { reason: 'support_access_disabled', path: req.path },
        createdAt: new Date(deps.now()).toISOString(),
      });
      sendError(
        res,
        req.requestId,
        'SUPPORT_ACCESS_REQUIRED',
        'Support access permission is required for this endpoint.',
      );
      return;
    }
    next();
  }

  // 4.3 GET /api/admin/metrics
  router.get(
    '/admin/metrics',
    deps.authenticate,
    requireAdmin,
    (req: Request, res: Response) => {
      const metrics = getAdminMetrics(deps.db);
      sendSuccess(res, 200, req.requestId, metrics);
    },
  );

  // 4.4 GET /api/admin/users
  router.get(
    '/admin/users',
    deps.authenticate,
    requireAdmin,
    validateQuery(adminUsersQuerySchema),
    (req: Request, res: Response) => {
      const query = req.validatedQuery as AdminUsersQuery;
      const result = listUsers(deps.db, query);
      sendSuccess(
        res,
        200,
        req.requestId,
        { items: result.items },
        buildPaginationMeta(query.page, query.limit, result.total),
      );
    },
  );

  // 4.4 POST /api/admin/users
  router.post(
    '/admin/users',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateBody(createUserSchema),
    async (req: Request, res: Response) => {
      const input = req.validatedBody as CreateUserInput;
      const created = await createUserService(
        deps.db,
        req.user!,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 201, req.requestId, created);
    },
  );

  // 4.5 PATCH /api/admin/users/:id
  router.patch(
    '/admin/users/:id',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateUuidParam('id'),
    validateBody(updateUserSchema),
    async (req: Request, res: Response) => {
      const targetUserId = req.validatedParams!.id!;
      const input = req.validatedBody as UpdateUserInput;
      const updated = await updateUserService(
        deps.db,
        req.user!,
        targetUserId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  // 4.6 Departments CRUD
  router.get(
    '/admin/departments',
    deps.authenticate,
    requireAdmin,
    (req: Request, res: Response) => {
      const items = listAllDepartments(deps.db);
      sendSuccess(res, 200, req.requestId, { items });
    },
  );

  router.post(
    '/admin/departments',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateBody(createDepartmentSchema),
    (req: Request, res: Response) => {
      const input = req.validatedBody as CreateDepartmentInput;
      const created = createDepartmentService(
        deps.db,
        req.user!,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 201, req.requestId, created);
    },
  );

  router.patch(
    '/admin/departments/:id',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateUuidParam('id'),
    validateBody(updateDepartmentSchema),
    (req: Request, res: Response) => {
      const deptId = req.validatedParams!.id!;
      const input = req.validatedBody as UpdateDepartmentInput;
      const updated = updateDepartmentService(
        deps.db,
        req.user!,
        deptId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  // 4.6 Categories CRUD
  router.get(
    '/admin/categories',
    deps.authenticate,
    requireAdmin,
    (req: Request, res: Response) => {
      const items = listAllCategories(deps.db);
      sendSuccess(res, 200, req.requestId, { items });
    },
  );

  router.post(
    '/admin/categories',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateBody(createCategorySchema),
    (req: Request, res: Response) => {
      const input = req.validatedBody as CreateCategoryInput;
      const created = createCategoryService(
        deps.db,
        req.user!,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 201, req.requestId, created);
    },
  );

  router.patch(
    '/admin/categories/:id',
    deps.authenticate,
    deps.csrf,
    requireAdmin,
    validateUuidParam('id'),
    validateBody(updateCategorySchema),
    (req: Request, res: Response) => {
      const categoryId = req.validatedParams!.id!;
      const input = req.validatedBody as UpdateCategoryInput;
      const updated = updateCategoryService(
        deps.db,
        req.user!,
        categoryId,
        input,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, updated);
    },
  );

  // 4.7 Audited Support Access
  router.get(
    '/admin/support/complaints',
    deps.authenticate,
    requireAdmin,
    requireSupportAccess,
    validateQuery(supportComplaintListQuerySchema),
    (req: Request, res: Response) => {
      const query = req.validatedQuery as SupportComplaintListQuery;
      const result = listSupportComplaintsService(
        deps.db,
        req.user!,
        query,
        req.requestId,
        deps.now(),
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

  router.get(
    '/admin/support/complaints/:id',
    deps.authenticate,
    requireAdmin,
    requireSupportAccess,
    validateUuidParam('id'),
    validateQuery(supportAccessQuerySchema),
    (req: Request, res: Response) => {
      const complaintId = req.validatedParams!.id!;
      const query = req.validatedQuery as SupportAccessQuery;
      const detail = viewSupportComplaintService(
        deps.db,
        req.user!,
        complaintId,
        query.reason,
        req.requestId,
        deps.now(),
      );
      sendSuccess(res, 200, req.requestId, detail);
    },
  );

  // 4.8 Audit Events Viewer
  router.get(
    '/admin/audit-events',
    deps.authenticate,
    requireAdmin,
    validateQuery(auditEventsQuerySchema),
    (req: Request, res: Response) => {
      const query = req.validatedQuery as AuditEventsQuery;
      const result = listAuditEvents(deps.db, query);
      sendSuccess(
        res,
        200,
        req.requestId,
        { items: result.items },
        buildPaginationMeta(query.page, query.limit, result.total),
      );
    },
  );

  return router;
}
