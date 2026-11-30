import crypto from 'node:crypto';
import {
  isTransitionAllowedViaStatusEndpoint,
  isWithinReopenWindow,
  type AssignComplaintInput,
  type CommentDto,
  type ComplaintAssignedDto,
  type ComplaintCreatedDto,
  type ComplaintDetailDto,
  type ComplaintStatusUpdatedDto,
  type CreateCommentInput,
  type CreateComplaintInput,
  type TransitionStatusInput,
  type UpdateComplaintMetadataInput,
} from '@campusdesk/shared';
import { insertAuditEvent } from '../../db/auditRepo.js';
import {
  assignComplaintToFaculty,
  findActiveHodIdsByDepartment,
  findDepartmentUserForAssignment,
  findScopedComplaintRow,
  generateNextTicketRef,
  hasPriorStudentVisibleComment,
  hydrateComplaintDetail,
  insertComment,
  insertComplaint,
  insertStatusHistory,
  updateComplaintMetadata,
  updateComplaintStatus,
  updateComplaintTimestamp,
} from '../../db/complaintRepo.js';
import { runInImmediateTransaction, type DatabaseHandle } from '../../db/connection.js';
import {
  findActiveCategoryById,
  findActiveDepartmentById,
} from '../../db/directoryRepo.js';
import { createNotification } from '../../db/notificationRepo.js';
import type { AuthenticatedUser } from '../../types/request.js';
import { AppError } from '../../utils/http.js';

export function createComplaintService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  input: CreateComplaintInput,
  requestId: string,
  nowMs: number,
): ComplaintCreatedDto {
  const nowIso = new Date(nowMs).toISOString();
  const utcYear = new Date(nowMs).getUTCFullYear();

  return runInImmediateTransaction(db, () => {
    const department = findActiveDepartmentById(db, input.departmentId);
    if (!department) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Selected department does not exist or is inactive.',
      );
    }

    const category = findActiveCategoryById(db, input.categoryId);
    if (!category) {
      throw new AppError(
        'VALIDATION_ERROR',
        'Selected category does not exist or is inactive.',
      );
    }

    const complaintId = crypto.randomUUID();
    const ticketRef = generateNextTicketRef(db, utcYear);

    insertComplaint(db, {
      id: complaintId,
      ticketRef,
      createdBy: actor.id,
      departmentId: input.departmentId,
      categoryId: input.categoryId,
      subject: input.subject,
      description: input.description,
      priority: input.priority,
      nowIso,
    });

    insertStatusHistory(db, {
      complaintId,
      changedBy: actor.id,
      oldStatus: null,
      newStatus: 'submitted',
      reason: null,
      createdAt: nowIso,
    });

    const hodIds = findActiveHodIdsByDepartment(db, input.departmentId);
    for (const hodId of hodIds) {
      createNotification(db, {
        userId: hodId,
        type: 'ticket_submitted',
        resourceId: complaintId,
        message: `New grievance ${ticketRef} submitted in ${department.code}.`,
        createdAt: nowIso,
      });
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'COMPLAINT_CREATED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        ticketRef,
        departmentId: input.departmentId,
        categoryId: input.categoryId,
        priority: input.priority,
      },
      createdAt: nowIso,
    });

    return {
      id: complaintId,
      ticketRef,
      status: 'submitted',
      priority: input.priority,
      createdAt: nowIso,
    };
  });
}

export function addCommentService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  complaintId: string,
  input: CreateCommentInput,
  requestId: string,
  nowMs: number,
): CommentDto {
  if (actor.role === 'admin') {
    throw new AppError('FORBIDDEN', 'Administrators cannot post complaint comments.');
  }

  const nowIso = new Date(nowMs).toISOString();
  const scopedActor = {
    id: actor.id,
    role: actor.role as 'student' | 'faculty' | 'hod',
    departmentId: actor.departmentId,
  };

  return runInImmediateTransaction(db, () => {
    const complaint = findScopedComplaintRow(db, complaintId, scopedActor);
    if (!complaint) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    if (complaint.status === 'closed') {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        'Cannot add comments to a closed complaint.',
      );
    }

    const commentId = crypto.randomUUID();
    insertComment(db, {
      id: commentId,
      complaintId,
      authorId: actor.id,
      body: input.body,
      visibility: input.visibility,
      createdAt: nowIso,
    });
    updateComplaintTimestamp(db, complaintId, nowIso);

    if (input.visibility === 'internal_staff') {
      // Never notify students for internal_staff notes (ADR-010)
      if (actor.role === 'faculty') {
        const hodIds = findActiveHodIdsByDepartment(db, complaint.department_id);
        for (const hodId of hodIds) {
          if (hodId !== actor.id) {
            createNotification(db, {
              userId: hodId,
              type: 'comment_added',
              resourceId: complaintId,
              message: `Internal staff note added on ${complaint.ticket_ref}.`,
              createdAt: nowIso,
            });
          }
        }
      } else if (actor.role === 'hod' && complaint.assigned_to) {
        createNotification(db, {
          userId: complaint.assigned_to,
          type: 'comment_added',
          resourceId: complaintId,
          message: `Internal staff note added on ${complaint.ticket_ref}.`,
          createdAt: nowIso,
        });
      }
    } else {
      // student_visible notification routing
      if (actor.role === 'student') {
        if (complaint.assigned_to) {
          createNotification(db, {
            userId: complaint.assigned_to,
            type: 'comment_added',
            resourceId: complaintId,
            message: `Student added a comment on ${complaint.ticket_ref}.`,
            createdAt: nowIso,
          });
        } else {
          const hodIds = findActiveHodIdsByDepartment(db, complaint.department_id);
          for (const hodId of hodIds) {
            createNotification(db, {
              userId: hodId,
              type: 'comment_added',
              resourceId: complaintId,
              message: `Student added a comment on ${complaint.ticket_ref}.`,
              createdAt: nowIso,
            });
          }
        }
      } else {
        createNotification(db, {
          userId: complaint.created_by,
          type: 'comment_added',
          resourceId: complaintId,
          message: `New response added on grievance ${complaint.ticket_ref}.`,
          createdAt: nowIso,
        });
      }
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'COMPLAINT_COMMENT_ADDED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        ticketRef: complaint.ticket_ref,
        visibility: input.visibility,
      },
      createdAt: nowIso,
    });

    return {
      id: commentId,
      author: {
        id: actor.id,
        displayName: actor.displayName,
        role: actor.role,
      },
      body: input.body,
      visibility: input.visibility,
      createdAt: nowIso,
    };
  });
}

export function updateMetadataService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  complaintId: string,
  input: UpdateComplaintMetadataInput,
  requestId: string,
  nowMs: number,
): ComplaintDetailDto {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const complaint = findScopedComplaintRow(db, complaintId, {
      id: actor.id,
      role: 'hod',
      departmentId: actor.departmentId,
    });
    if (!complaint) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    if (complaint.status === 'closed') {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        'Cannot update triage metadata on a closed complaint.',
      );
    }

    let nextCategoryId = complaint.category_id;
    if (input.categoryId !== undefined) {
      const category = findActiveCategoryById(db, input.categoryId);
      if (!category) {
        throw new AppError(
          'VALIDATION_ERROR',
          'Selected category does not exist or is inactive.',
        );
      }
      nextCategoryId = category.id;
    }

    const nextPriority = input.priority ?? complaint.priority;

    updateComplaintMetadata(db, {
      complaintId,
      departmentId: complaint.department_id,
      priority: nextPriority,
      categoryId: nextCategoryId,
      nowIso,
    });

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: 'COMPLAINT_METADATA_UPDATED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        ticketRef: complaint.ticket_ref,
        priority: nextPriority,
        categoryId: nextCategoryId,
      },
      createdAt: nowIso,
    });

    const updated = findScopedComplaintRow(db, complaintId, {
      id: actor.id,
      role: 'hod',
      departmentId: actor.departmentId,
    });
    if (!updated) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    return hydrateComplaintDetail(db, updated, true);
  });
}

export function transitionStatusService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  complaintId: string,
  input: TransitionStatusInput,
  requestId: string,
  nowMs: number,
): ComplaintStatusUpdatedDto {
  const nowIso = new Date(nowMs).toISOString();
  const scopedActor = {
    id: actor.id,
    role: actor.role as 'student' | 'faculty' | 'hod',
    departmentId: actor.departmentId,
  };

  return runInImmediateTransaction(db, () => {
    const complaint = findScopedComplaintRow(db, complaintId, scopedActor);
    if (!complaint) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    const fromStatus = complaint.status;
    const toStatus = input.status;

    if (!isTransitionAllowedViaStatusEndpoint(fromStatus, toStatus)) {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        `Transition from "${fromStatus}" to "${toStatus}" is not allowed.`,
      );
    }

    const cleanReason = input.reason?.trim() || null;

    if ((fromStatus === 'submitted' || fromStatus === 'triaged') && toStatus === 'closed') {
      if (!cleanReason) {
        throw new AppError(
          'INVALID_STATE_TRANSITION',
          'A closure reason is required when closing a submitted or triaged complaint.',
        );
      }
    }

    if (fromStatus === 'reopened' && toStatus === 'in_progress') {
      if (!complaint.assigned_to) {
        throw new AppError(
          'INVALID_STATE_TRANSITION',
          'A reopened complaint must have an assigned faculty member before resuming work.',
        );
      }
    }

    if (fromStatus === 'in_progress' && toStatus === 'resolved') {
      const hasComment = hasPriorStudentVisibleComment(db, complaintId);
      if (!cleanReason && !hasComment) {
        throw new AppError(
          'INVALID_STATE_TRANSITION',
          'Resolving a complaint requires a reason or at least one student-visible comment.',
        );
      }
    }

    if (fromStatus === 'resolved' && toStatus === 'reopened') {
      if (!cleanReason) {
        throw new AppError(
          'INVALID_STATE_TRANSITION',
          'A reopen reason is required.',
        );
      }
      if (!isWithinReopenWindow(complaint.resolved_at, nowMs)) {
        throw new AppError(
          'INVALID_STATE_TRANSITION',
          'Complaint can only be reopened within 7 days of resolution.',
        );
      }
    }

    const nextResolvedAt = toStatus === 'resolved' ? nowIso : complaint.resolved_at;

    updateComplaintStatus(db, {
      complaintId,
      status: toStatus,
      resolvedAt: nextResolvedAt,
      nowIso,
    });

    insertStatusHistory(db, {
      complaintId,
      changedBy: actor.id,
      oldStatus: fromStatus,
      newStatus: toStatus,
      reason: cleanReason,
      createdAt: nowIso,
    });

    if (actor.role === 'student') {
      const notifiedUsers = new Set<string>();
      if (complaint.assigned_to) {
        notifiedUsers.add(complaint.assigned_to);
      }
      if (toStatus === 'reopened' || !complaint.assigned_to) {
        for (const hodId of findActiveHodIdsByDepartment(db, complaint.department_id)) {
          notifiedUsers.add(hodId);
        }
      }
      for (const targetUserId of notifiedUsers) {
        createNotification(db, {
          userId: targetUserId,
          type: 'status_changed',
          resourceId: complaintId,
          message: `Grievance ${complaint.ticket_ref} status changed to ${toStatus}.`,
          createdAt: nowIso,
        });
      }
    } else {
      createNotification(db, {
        userId: complaint.created_by,
        type: 'status_changed',
        resourceId: complaintId,
        message: `Grievance ${complaint.ticket_ref} status changed to ${toStatus}.`,
        createdAt: nowIso,
      });
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: toStatus === 'triaged' ? 'COMPLAINT_TRIAGED' : 'COMPLAINT_STATUS_CHANGED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        ticketRef: complaint.ticket_ref,
        oldStatus: fromStatus,
        newStatus: toStatus,
        reason: cleanReason,
      },
      createdAt: nowIso,
    });

    return {
      id: complaintId,
      ticketRef: complaint.ticket_ref,
      status: toStatus,
      resolvedAt: nextResolvedAt,
      updatedAt: nowIso,
    };
  });
}

export function assignComplaintService(
  db: DatabaseHandle,
  actor: AuthenticatedUser,
  complaintId: string,
  input: AssignComplaintInput,
  requestId: string,
  nowMs: number,
): ComplaintAssignedDto {
  const nowIso = new Date(nowMs).toISOString();

  return runInImmediateTransaction(db, () => {
    const complaint = findScopedComplaintRow(db, complaintId, {
      id: actor.id,
      role: 'hod',
      departmentId: actor.departmentId,
    });
    if (!complaint) {
      throw new AppError('NOT_FOUND', 'Complaint not found.');
    }

    const assignee = findDepartmentUserForAssignment(
      db,
      input.facultyId,
      complaint.department_id,
    );
    if (!assignee) {
      throw new AppError('NOT_FOUND', 'Target faculty member not found in department.');
    }

    if (assignee.role !== 'faculty' || !assignee.isActive) {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        'Assignee must be an active faculty member in the same department.',
      );
    }

    if (complaint.status === 'resolved' || complaint.status === 'closed') {
      throw new AppError(
        'INVALID_STATE_TRANSITION',
        `Cannot assign a complaint in "${complaint.status}" status.`,
      );
    }

    const isReassign = complaint.assigned_to !== null;
    const nextStatus = complaint.status === 'in_progress' ? 'in_progress' : 'assigned';

    assignComplaintToFaculty(db, {
      complaintId,
      departmentId: complaint.department_id,
      facultyId: assignee.id,
      nextStatus,
      nowIso,
    });

    if (nextStatus !== complaint.status) {
      insertStatusHistory(db, {
        complaintId,
        changedBy: actor.id,
        oldStatus: complaint.status,
        newStatus: nextStatus,
        reason: null,
        createdAt: nowIso,
      });
    }

    createNotification(db, {
      userId: assignee.id,
      type: 'ticket_assigned',
      resourceId: complaintId,
      message: `Grievance ${complaint.ticket_ref} has been assigned to you.`,
      createdAt: nowIso,
    });

    if (nextStatus !== complaint.status) {
      createNotification(db, {
        userId: complaint.created_by,
        type: 'status_changed',
        resourceId: complaintId,
        message: `Grievance ${complaint.ticket_ref} has been assigned for review.`,
        createdAt: nowIso,
      });
    }

    insertAuditEvent(db, {
      actorUserId: actor.id,
      action: isReassign ? 'COMPLAINT_REASSIGNED' : 'COMPLAINT_ASSIGNED',
      targetType: 'complaint',
      targetId: complaintId,
      requestId,
      outcome: 'SUCCESS',
      metadataMinimized: {
        ticketRef: complaint.ticket_ref,
        facultyId: assignee.id,
        previousStatus: complaint.status,
        newStatus: nextStatus,
      },
      createdAt: nowIso,
    });

    return {
      id: complaintId,
      ticketRef: complaint.ticket_ref,
      status: nextStatus,
      assignedTo: {
        id: assignee.id,
        displayName: assignee.displayName,
      },
    };
  });
}
