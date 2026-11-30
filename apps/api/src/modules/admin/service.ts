import crypto from 'node:crypto';
import type {
  AuditAction,
  CategoryDto,
  ComplaintDetailDto,
  ComplaintSummaryDto,
  CreateCategoryInput,
  CreateDepartmentInput,
  CreateUserInput,
  DepartmentDto,
  SupportComplaintListQuery,
  UpdateCategoryInput,
  UpdateDepartmentInput,
  UpdateUserInput,
  UserDto,
} from '@campusdesk/shared';
import {
  countActiveAssignmentsForFaculty,
  findSupportComplaintDetailById,
  findUserByEmail,
  findUserById,
  insertUser,
  listSupportComplaints,
  updateUserRecord,
} from '../../db/adminRepo.js';
import { insertAuditEvent } from '../../db/auditRepo.js';
import { revokeAllSessionsForUser } from '../../db/authRepo.js';
import { findActiveHodIdsByDepartment } from '../../db/complaintRepo.js';
import { runInImmediateTransaction, type DatabaseHandle } from '../../db/connection.js';
import {
  createCategory,
  createDepartment,
  findActiveDepartmentById,
  findCategoryById,
  findDepartmentById,
  updateCategory,
  updateDepartment,
} from '../../db/directoryRepo.js';
import { createNotification } from '../../db/notificationRepo.js';
import type { AuthenticatedUser } from '../../types/request.js';
import { AppError } from '../../utils/http.js';
import { hashPassword } from '../../utils/password.js';

function isUniqueConstraintError(err: unknown): boolean {
  if (!err || typeof err !== 'object' || !('code' in err)) {
    return false;
  }
  const code = String((err as { code: unknown }).code);
  return code === 'SQLITE_CONSTRAINT_UNIQUE' || code === 'SQLITE_CONSTRAINT_PRIMARYKEY';
}

export async function createUserService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  input: CreateUserInput,
  requestId: string,
  nowMs: number,
): Promise<UserDto> {
  const passwordHash = await hashPassword(input.password);
  const nowIso = new Date(nowMs).toISOString();
  const userId = crypto.randomUUID();

  return runInImmediateTransaction(db, () => {
    const existing = findUserByEmail(db, input.email);
    if (existing) {
      throw new AppError('CONFLICT', 'A user with this email already exists.');
    }

    if (input.departmentId !== null) {
      const dept = findActiveDepartmentById(db, input.departmentId);
      if (!dept) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Target department does not exist or is inactive.',
        );
      }
    }

    try {
      insertUser(db, {
        id: userId,
        email: input.email,
        displayName: input.displayName,
        passwordHash,
        role: input.role,
        departmentId: input.departmentId,
        supportAccessEnabled: input.supportAccessEnabled,
        nowIso,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError('CONFLICT', 'A user with this email already exists.');
      }
      throw err;
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'USER_CREATED',
      targetType: 'user',
      targetId: userId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        role: input.role,
        departmentId: input.departmentId,
        supportAccessEnabled: input.supportAccessEnabled,
      },
      createdAt: nowIso,
    });

    const created = findUserById(db, userId);
    if (!created) {
      throw new AppError('INTERNAL_ERROR', 'Failed to load created user.');
    }
    return created;
  });
}

export async function updateUserService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  targetUserId: string,
  input: UpdateUserInput,
  requestId: string,
  nowMs: number,
): Promise<UserDto> {
  const hashedPassword =
    input.password !== undefined ? await hashPassword(input.password) : null;
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const existing = findUserById(db, targetUserId);
    if (!existing) {
      throw new AppError('NOT_FOUND', 'User not found.');
    }

    // Self-protection guard
    if (targetUserId === actor.id) {
      if (
        input.isActive === false ||
        (input.role !== undefined && input.role !== 'admin')
      ) {
        throw new AppError(
          'CONFLICT',
          'Administrators cannot suspend or demote their own account.',
        );
      }
    }

    const nextRole = input.role ?? existing.role;
    const nextDepartmentId =
      input.departmentId !== undefined ? input.departmentId : existing.departmentId;
    const nextSupportAccessEnabled =
      input.supportAccessEnabled !== undefined
        ? input.supportAccessEnabled
        : existing.supportAccessEnabled;
    const nextIsActive =
      input.isActive !== undefined ? input.isActive : existing.isActive;
    const nextDisplayName = input.displayName ?? existing.displayName;

    // Merged cross-field invariants
    if (nextRole === 'admin' && nextDepartmentId !== null) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Administrator accounts must have departmentId set to null.',
      );
    }
    if (nextRole !== 'admin' && nextDepartmentId === null) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Non-administrator accounts require a valid departmentId.',
      );
    }
    if (nextRole !== 'admin' && nextSupportAccessEnabled) {
      throw new AppError(
        'VALIDATION_ERROR',
        'supportAccessEnabled can only be enabled for admin accounts.',
      );
    }

    if (nextDepartmentId !== null) {
      const deptChanging = nextDepartmentId !== existing.departmentId;
      const dept = deptChanging
        ? findActiveDepartmentById(db, nextDepartmentId)
        : findDepartmentById(db, nextDepartmentId);
      if (!dept) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Target department does not exist or is inactive.',
        );
      }
    }

    const roleOrDeptChanged =
      nextRole !== existing.role || nextDepartmentId !== existing.departmentId;

    if (existing.role === 'faculty' && roleOrDeptChanged) {
      const activeAssignments = countActiveAssignmentsForFaculty(db, existing.id);
      if (activeAssignments > 0) {
        throw new AppError(
          'CONFLICT',
          'Cannot change role or department while faculty member has active assigned or in-progress complaints.',
        );
      }
    }

    updateUserRecord(db, {
      id: existing.id,
      displayName: nextDisplayName,
      role: nextRole,
      departmentId: nextDepartmentId,
      isActive: nextIsActive,
      supportAccessEnabled: nextSupportAccessEnabled,
      passwordHash: hashedPassword,
      nowIso,
    });

    const mustRevokeSessions =
      !nextIsActive || roleOrDeptChanged || hashedPassword !== null;
    if (mustRevokeSessions) {
      revokeAllSessionsForUser(db, existing.id, nowIso);
    }

    // Notify department HOD(s) if suspending a faculty member with open assigned tickets
    if (
      existing.isActive &&
      !nextIsActive &&
      existing.role === 'faculty' &&
      existing.departmentId !== null
    ) {
      const openTickets = db
        .prepare(`
          SELECT id, ticket_ref
          FROM complaints
          WHERE assigned_to = ?
            AND status IN ('assigned', 'in_progress', 'reopened')
        `)
        .all(existing.id) as Array<{ id: string; ticket_ref: string }>;

      if (openTickets.length > 0) {
        const hodIds = findActiveHodIdsByDepartment(db, existing.departmentId);
        const firstTicket = openTickets[0]!;
        for (const hodId of hodIds) {
          createNotification(db, {
            userId: hodId,
            type: 'ticket_assigned',
            resourceId: firstTicket.id,
            message: `Faculty ${existing.displayName} was suspended with ${String(openTickets.length)} open ticket(s) (e.g. ${firstTicket.ticket_ref}).`,
            createdAt: nowIso,
          });
        }
      }
    }

    let action: AuditAction = 'USER_UPDATED';
    if (existing.isActive && !nextIsActive) {
      action = 'USER_SUSPENDED';
    } else if (nextRole !== existing.role) {
      action = 'ROLE_MODIFIED';
    } else if (hashedPassword !== null) {
      action = 'USER_PASSWORD_RESET';
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action,
      targetType: 'user',
      targetId: existing.id,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        role: nextRole,
        departmentId: nextDepartmentId,
        isActive: nextIsActive,
        supportAccessEnabled: nextSupportAccessEnabled,
        sessionsRevoked: mustRevokeSessions,
      },
      createdAt: nowIso,
    });

    const updated = findUserById(db, existing.id);
    if (!updated) {
      throw new AppError('INTERNAL_ERROR', 'Failed to load updated user.');
    }
    return updated;
  });
}

export function createDepartmentService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  input: CreateDepartmentInput,
  requestId: string,
  nowMs: number,
): DepartmentDto {
  const nowIso = new Date(nowMs).toISOString();
  const deptId = crypto.randomUUID();

  return runInImmediateTransaction(db, () => {
    let created: DepartmentDto;
    try {
      created = createDepartment(db, {
        id: deptId,
        code: input.code,
        name: input.name,
        nowIso,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError(
          'CONFLICT',
          'A department with that code or name already exists.',
        );
      }
      throw err;
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'DEPARTMENT_CREATED',
      targetType: 'department',
      targetId: deptId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: { code: created.code, name: created.name },
      createdAt: nowIso,
    });

    return created;
  });
}

export function updateDepartmentService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  departmentId: string,
  input: UpdateDepartmentInput,
  requestId: string,
  nowMs: number,
): DepartmentDto {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const existing = findDepartmentById(db, departmentId);
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Department not found.');
    }

    const nextCode = input.code ?? existing.code;
    const nextName = input.name ?? existing.name;
    const nextIsActive = input.isActive ?? existing.isActive;

    let updated: DepartmentDto | null = null;
    try {
      updated = updateDepartment(db, departmentId, {
        code: nextCode,
        name: nextName,
        isActive: nextIsActive,
        nowIso,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError(
          'CONFLICT',
          'A department with that code or name already exists.',
        );
      }
      throw err;
    }

    if (!updated) {
      throw new AppError('NOT_FOUND', 'Department not found.');
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'DEPARTMENT_UPDATED',
      targetType: 'department',
      targetId: departmentId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        code: updated.code,
        name: updated.name,
        isActive: updated.isActive,
      },
      createdAt: nowIso,
    });

    return updated;
  });
}

export function createCategoryService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  input: CreateCategoryInput,
  requestId: string,
  nowMs: number,
): CategoryDto {
  const nowIso = new Date(nowMs).toISOString();
  const categoryId = crypto.randomUUID();

  return runInImmediateTransaction(db, () => {
    let created: CategoryDto;
    try {
      created = createCategory(db, {
        id: categoryId,
        name: input.name,
        nowIso,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError('CONFLICT', 'A category with that name already exists.');
      }
      throw err;
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'CATEGORY_CREATED',
      targetType: 'category',
      targetId: categoryId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: { name: created.name },
      createdAt: nowIso,
    });

    return created;
  });
}

export function updateCategoryService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  categoryId: string,
  input: UpdateCategoryInput,
  requestId: string,
  nowMs: number,
): CategoryDto {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const existing = findCategoryById(db, categoryId);
    if (!existing) {
      throw new AppError('NOT_FOUND', 'Category not found.');
    }

    const nextName = input.name ?? existing.name;
    const nextIsActive = input.isActive ?? existing.isActive;

    let updated: CategoryDto | null = null;
    try {
      updated = updateCategory(db, categoryId, {
        name: nextName,
        isActive: nextIsActive,
      });
    } catch (err) {
      if (isUniqueConstraintError(err)) {
        throw new AppError('CONFLICT', 'A category with that name already exists.');
      }
      throw err;
    }

    if (!updated) {
      throw new AppError('NOT_FOUND', 'Category not found.');
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'CATEGORY_UPDATED',
      targetType: 'category',
      targetId: categoryId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: { name: updated.name, isActive: updated.isActive },
      createdAt: nowIso,
    });

    return updated;
  });
}

export function listSupportComplaintsService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  query: SupportComplaintListQuery,
  requestId: string,
  nowMs: number,
): { items: ComplaintSummaryDto[]; total: number } {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const result = listSupportComplaints(db, query);

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'ADMIN_SUPPORT_COMPLAINT_LISTED',
      targetType: 'complaint',
      targetId: null,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        reason: query.reason,
        status: query.status ?? null,
        departmentId: query.departmentId ?? null,
        resultCount: result.items.length,
      },
      createdAt: nowIso,
    });

    return result;
  });
}

export function viewSupportComplaintService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  complaintId: string,
  reason: string,
  requestId: string,
  nowMs: number,
): ComplaintDetailDto {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const detail = findSupportComplaintDetailById(db, complaintId);
    if (!detail) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'ADMIN_SUPPORT_COMPLAINT_VIEWED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        reason,
        ticketRef: detail.ticketRef,
      },
      createdAt: nowIso,
    });

    return detail;
  });
}
