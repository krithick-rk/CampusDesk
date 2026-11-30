import { z } from 'zod';
import {
  AUDIT_OUTCOMES,
  AUDIT_TARGET_TYPES,
  COMPLAINT_STATUSES,
  USER_ROLES,
} from '../types/domain.js';
import {
  booleanQueryParamSchema,
  isoDateOrDateTimeSchema,
  passwordPolicySchema,
  positiveIntQueryParamSchema,
  uuidSchema,
} from './common.js';

/**
 * GET /api/admin/users (docs/API_CONTRACT.md §4.4)
 */
export const adminUsersQuerySchema = z.strictObject({
  role: z.enum(USER_ROLES).optional(),
  isActive: booleanQueryParamSchema.optional(),
  page: positiveIntQueryParamSchema(1),
  limit: positiveIntQueryParamSchema(50, 100),
});

export type AdminUsersQuery = z.infer<typeof adminUsersQuerySchema>;

/**
 * POST /api/admin/users (docs/API_CONTRACT.md §4.4)
 */
export const createUserSchema = z
  .strictObject({
    email: z.string().trim().toLowerCase().email().max(255),
    displayName: z.string().trim().min(2).max(100),
    password: passwordPolicySchema,
    role: z.enum(USER_ROLES),
    departmentId: uuidSchema.nullable(),
    supportAccessEnabled: z.boolean().default(false),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'admin' && data.departmentId !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['departmentId'],
        message: 'Administrator accounts must have departmentId set to null.',
      });
    }
    if (data.role !== 'admin' && data.departmentId === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['departmentId'],
        message: 'Non-administrator accounts require a valid departmentId.',
      });
    }
    if (data.role !== 'admin' && data.supportAccessEnabled) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['supportAccessEnabled'],
        message: 'supportAccessEnabled can only be enabled for admin accounts.',
      });
    }
  });

export type CreateUserInput = z.infer<typeof createUserSchema>;

/**
 * PATCH /api/admin/users/:id (docs/API_CONTRACT.md §4.5)
 */
export const updateUserSchema = z
  .strictObject({
    displayName: z.string().trim().min(2).max(100).optional(),
    role: z.enum(USER_ROLES).optional(),
    departmentId: uuidSchema.nullable().optional(),
    isActive: z.boolean().optional(),
    supportAccessEnabled: z.boolean().optional(),
    password: passwordPolicySchema.optional(),
  })
  .refine(
    (data) =>
      data.displayName !== undefined ||
      data.role !== undefined ||
      data.departmentId !== undefined ||
      data.isActive !== undefined ||
      data.supportAccessEnabled !== undefined ||
      data.password !== undefined,
    {
      message: 'At least one updatable field must be provided.',
    },
  )
  .superRefine((data, ctx) => {
    if (data.role === 'admin' && data.departmentId !== undefined && data.departmentId !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['departmentId'],
        message: 'Administrator accounts must have departmentId set to null.',
      });
    }
    if (data.role !== undefined && data.role !== 'admin' && data.departmentId === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['departmentId'],
        message: 'Non-administrator accounts cannot have departmentId set to null.',
      });
    }
    if (data.role !== undefined && data.role !== 'admin' && data.supportAccessEnabled === true) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['supportAccessEnabled'],
        message: 'supportAccessEnabled can only be enabled for admin accounts.',
      });
    }
  });

export type UpdateUserInput = z.infer<typeof updateUserSchema>;

/**
 * POST /api/admin/departments (docs/API_CONTRACT.md §4.6)
 */
export const createDepartmentSchema = z.strictObject({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2)
    .max(16)
    .regex(/^[A-Z0-9_-]+$/, 'Department code must contain A-Z, 0-9, _ or - only.'),
  name: z.string().trim().min(2).max(100),
});

export type CreateDepartmentInput = z.infer<typeof createDepartmentSchema>;

/**
 * PATCH /api/admin/departments/:id (docs/API_CONTRACT.md §4.6)
 */
export const updateDepartmentSchema = z
  .strictObject({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2)
      .max(16)
      .regex(/^[A-Z0-9_-]+$/, 'Department code must contain A-Z, 0-9, _ or - only.')
      .optional(),
    name: z.string().trim().min(2).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) =>
      data.code !== undefined ||
      data.name !== undefined ||
      data.isActive !== undefined,
    {
      message: 'At least one of code, name, or isActive must be provided.',
    },
  );

export type UpdateDepartmentInput = z.infer<typeof updateDepartmentSchema>;

/**
 * POST /api/admin/categories (docs/API_CONTRACT.md §4.6)
 */
export const createCategorySchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
});

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;

/**
 * PATCH /api/admin/categories/:id (docs/API_CONTRACT.md §4.6)
 */
export const updateCategorySchema = z
  .strictObject({
    name: z.string().trim().min(2).max(100).optional(),
    isActive: z.boolean().optional(),
  })
  .refine(
    (data) => data.name !== undefined || data.isActive !== undefined,
    {
      message: 'At least one of name or isActive must be provided.',
    },
  );

export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;

/**
 * GET /api/admin/support/complaints/:id?reason=... (docs/API_CONTRACT.md §4.7)
 */
export const supportAccessQuerySchema = z.strictObject({
  reason: z.string().trim().min(10).max(250),
});

export type SupportAccessQuery = z.infer<typeof supportAccessQuerySchema>;

/**
 * GET /api/admin/support/complaints?reason=... (docs/API_CONTRACT.md §4.7)
 */
export const supportComplaintListQuerySchema = z.strictObject({
  reason: z.string().trim().min(10).max(250),
  q: z
    .string()
    .trim()
    .max(100)
    .transform((val) => (val === '' ? undefined : val))
    .optional(),
  status: z.enum(COMPLAINT_STATUSES).optional(),
  departmentId: uuidSchema.optional(),
  page: positiveIntQueryParamSchema(1),
  limit: positiveIntQueryParamSchema(20, 50),
});

export type SupportComplaintListQuery = z.infer<
  typeof supportComplaintListQuerySchema
>;

/**
 * GET /api/admin/audit-events (docs/API_CONTRACT.md §4.8)
 */
export const auditEventsQuerySchema = z.strictObject({
  actorUserId: uuidSchema.optional(),
  action: z.string().trim().min(1).max(100).optional(),
  targetType: z.enum(AUDIT_TARGET_TYPES).optional(),
  targetId: uuidSchema.optional(),
  outcome: z.enum(AUDIT_OUTCOMES).optional(),
  from: isoDateOrDateTimeSchema.optional(),
  to: isoDateOrDateTimeSchema.optional(),
  page: positiveIntQueryParamSchema(1),
  limit: positiveIntQueryParamSchema(20, 100),
});

export type AuditEventsQuery = z.infer<typeof auditEventsQuerySchema>;
