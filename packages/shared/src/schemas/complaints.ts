import { z } from 'zod';
import {
  COMMENT_VISIBILITIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_SORT_FIELDS,
  COMPLAINT_STATUSES,
  SORT_ORDERS,
  TRANSITIONABLE_STATUSES,
} from '../types/domain.js';
import { positiveIntQueryParamSchema, uuidSchema } from './common.js';

/**
 * POST /api/complaints (docs/API_CONTRACT.md §3.1)
 */
export const createComplaintSchema = z.strictObject({
  departmentId: uuidSchema,
  categoryId: uuidSchema,
  subject: z.string().trim().min(10).max(150),
  description: z.string().trim().min(20).max(4000),
  priority: z.enum(COMPLAINT_PRIORITIES).default('standard'),
});

export type CreateComplaintInput = z.infer<typeof createComplaintSchema>;

/**
 * GET /api/complaints (docs/API_CONTRACT.md §3.2)
 */
export const complaintListQuerySchema = z.strictObject({
  q: z
    .string()
    .trim()
    .max(100)
    .transform((val) => (val === '' ? undefined : val))
    .optional(),
  status: z.enum(COMPLAINT_STATUSES).optional(),
  priority: z.enum(COMPLAINT_PRIORITIES).optional(),
  categoryId: uuidSchema.optional(),
  sortBy: z.enum(COMPLAINT_SORT_FIELDS).default('createdAt'),
  sortOrder: z.enum(SORT_ORDERS).default('desc'),
  page: positiveIntQueryParamSchema(1),
  limit: positiveIntQueryParamSchema(20, 50),
});

export type ComplaintListQuery = z.infer<typeof complaintListQuerySchema>;

/**
 * POST /api/complaints/:id/comments (docs/API_CONTRACT.md §3.4)
 */
export const createCommentSchema = z.strictObject({
  body: z.string().trim().min(1).max(2000),
  visibility: z.enum(COMMENT_VISIBILITIES).default('student_visible'),
});

export type CreateCommentInput = z.infer<typeof createCommentSchema>;

/**
 * PATCH /api/complaints/:id (docs/API_CONTRACT.md §3.5)
 */
export const updateComplaintMetadataSchema = z
  .strictObject({
    priority: z.enum(COMPLAINT_PRIORITIES).optional(),
    categoryId: uuidSchema.optional(),
  })
  .refine(
    (data) => data.priority !== undefined || data.categoryId !== undefined,
    {
      message: 'At least one of priority or categoryId must be provided.',
    },
  );

export type UpdateComplaintMetadataInput = z.infer<
  typeof updateComplaintMetadataSchema
>;

/**
 * PATCH /api/complaints/:id/status (docs/API_CONTRACT.md §3.6)
 * Rejects 'assigned' at runtime via isDirectAssignedStatusPayload -> 400 INVALID_STATE_TRANSITION.
 */
export const transitionStatusSchema = z.strictObject({
  status: z.enum(TRANSITIONABLE_STATUSES),
  reason: z
    .string()
    .trim()
    .max(500)
    .transform((val) => (val === '' ? undefined : val))
    .optional(),
});

export type TransitionStatusInput = z.infer<typeof transitionStatusSchema>;

/**
 * Detects an attempt to transition directly to 'assigned' via PATCH /status
 * (without unknown keys) so the API can return 400 INVALID_STATE_TRANSITION
 * per docs/API_CONTRACT.md §0/§3.6 and docs/TEST_PLAN.md FLOW-01.
 */
const assignedStatusAttemptSchema = z.strictObject({
  status: z.literal('assigned'),
  reason: z.string().trim().max(500).optional(),
});

export function isDirectAssignedStatusPayload(body: unknown): boolean {
  return assignedStatusAttemptSchema.safeParse(body).success;
}

/**
 * POST /api/complaints/:id/assign (docs/API_CONTRACT.md §3.7)
 */
export const assignComplaintSchema = z.strictObject({
  facultyId: uuidSchema,
});

export type AssignComplaintInput = z.infer<typeof assignComplaintSchema>;
