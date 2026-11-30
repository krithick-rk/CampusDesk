import crypto from 'node:crypto';
import type {
  CommentDto,
  CommentVisibility,
  ComplaintDetailDto,
  ComplaintListQuery,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintSummaryDto,
  StatusHistoryDto,
  UserRole,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';
import { escapeLikePattern } from '../utils/sql.js';

export interface ScopedComplaintRow {
  id: string;
  ticket_ref: string;
  created_by: string;
  created_by_name: string;
  department_id: string;
  department_code: string;
  department_name: string;
  category_id: string;
  category_name: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
  subject: string;
  description: string;
  priority: ComplaintPriority;
  status: ComplaintStatus;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

interface ComplaintSummaryRow {
  id: string;
  ticket_ref: string;
  subject: string;
  status: ComplaintStatus;
  priority: ComplaintPriority;
  department_id: string;
  department_code: string;
  department_name: string;
  category_id: string;
  category_name: string;
  assigned_to: string | null;
  assigned_to_name: string | null;
  created_at: string;
  updated_at: string;
}

interface CommentRow {
  id: string;
  author_id: string;
  author_name: string;
  author_role: UserRole;
  body: string;
  visibility: CommentVisibility;
  created_at: string;
}

interface StatusHistoryRow {
  id: string;
  old_status: ComplaintStatus | null;
  new_status: ComplaintStatus;
  reason: string | null;
  changed_by_id: string;
  changed_by_name: string;
  created_at: string;
}

function mapComplaintSummary(row: ComplaintSummaryRow): ComplaintSummaryDto {
  return {
    id: row.id,
    ticketRef: row.ticket_ref,
    subject: row.subject,
    status: row.status,
    priority: row.priority,
    department: {
      id: row.department_id,
      code: row.department_code,
      name: row.department_name,
    },
    category: {
      id: row.category_id,
      name: row.category_name,
    },
    assignedTo:
      row.assigned_to && row.assigned_to_name
        ? { id: row.assigned_to, displayName: row.assigned_to_name }
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function generateNextTicketRef(db: DatabaseHandle, utcYear: number): string {
  const prefixPattern = `CD-${String(utcYear)}-%`;
  const row = db
    .prepare(`
      SELECT COALESCE(MAX(CAST(SUBSTR(ticket_ref, 9) AS INTEGER)), 0) + 1 AS next_seq
      FROM complaints
      WHERE ticket_ref LIKE ?
    `)
    .get(prefixPattern) as { next_seq: number };

  return `CD-${String(utcYear)}-${String(row.next_seq).padStart(4, '0')}`;
}

export function insertComplaint(
  db: DatabaseHandle,
  params: {
    id: string;
    ticketRef: string;
    createdBy: string;
    departmentId: string;
    categoryId: string;
    subject: string;
    description: string;
    priority: ComplaintPriority;
    nowIso: string;
  },
): void {
  db.prepare(`
    INSERT INTO complaints (
      id, ticket_ref, created_by, department_id, category_id, assigned_to,
      subject, description, priority, status, resolved_at, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?, 'submitted', NULL, ?, ?)
  `).run(
    params.id,
    params.ticketRef,
    params.createdBy,
    params.departmentId,
    params.categoryId,
    params.subject,
    params.description,
    params.priority,
    params.nowIso,
    params.nowIso,
  );
}

export function insertStatusHistory(
  db: DatabaseHandle,
  params: {
    complaintId: string;
    changedBy: string;
    oldStatus: ComplaintStatus | null;
    newStatus: ComplaintStatus;
    reason: string | null;
    createdAt: string;
  },
): string {
  const id = crypto.randomUUID();
  db.prepare(`
    INSERT INTO complaint_status_history (
      id, complaint_id, changed_by, old_status, new_status, reason, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.complaintId,
    params.changedBy,
    params.oldStatus,
    params.newStatus,
    params.reason,
    params.createdAt,
  );
  return id;
}

export function findActiveHodIdsByDepartment(
  db: DatabaseHandle,
  departmentId: string,
): string[] {
  const rows = db
    .prepare(`
      SELECT id
      FROM users
      WHERE role = 'hod'
        AND department_id = ?
        AND is_active = 1
    `)
    .all(departmentId) as Array<{ id: string }>;

  return rows.map((r) => r.id);
}

export function listScopedComplaints(
  db: DatabaseHandle,
  actor: { id: string; role: 'student' | 'faculty' | 'hod'; departmentId: string | null },
  query: ComplaintListQuery,
): { items: ComplaintSummaryDto[]; total: number } {
  const likePattern = query.q ? escapeLikePattern(query.q) : null;
  const status = query.status ?? null;
  const priority = query.priority ?? null;
  const categoryId = query.categoryId ?? null;
  const sortBy = query.sortBy;
  const sortOrder = query.sortOrder;
  const offset = (query.page - 1) * query.limit;

  if (actor.role === 'student') {
    const countRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM complaints c
        WHERE c.created_by = ?
          AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
          AND (? IS NULL OR c.status = ?)
          AND (? IS NULL OR c.priority = ?)
          AND (? IS NULL OR c.category_id = ?)
      `)
      .get(
        actor.id,
        likePattern,
        likePattern,
        likePattern,
        status,
        status,
        priority,
        priority,
        categoryId,
        categoryId,
      ) as { total: number };

    const rows = db
      .prepare(`
        SELECT
          c.id,
          c.ticket_ref,
          c.subject,
          c.status,
          c.priority,
          d.id AS department_id,
          d.code AS department_code,
          d.name AS department_name,
          cat.id AS category_id,
          cat.name AS category_name,
          c.assigned_to,
          u_ass.display_name AS assigned_to_name,
          c.created_at,
          c.updated_at
        FROM complaints c
        JOIN departments d ON d.id = c.department_id
        JOIN complaint_categories cat ON cat.id = c.category_id
        LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
        WHERE c.created_by = ?
          AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
          AND (? IS NULL OR c.status = ?)
          AND (? IS NULL OR c.priority = ?)
          AND (? IS NULL OR c.category_id = ?)
        ORDER BY
          CASE WHEN ? = 'createdAt' AND ? = 'asc' THEN c.created_at END ASC,
          CASE WHEN ? = 'createdAt' AND ? = 'desc' THEN c.created_at END DESC,
          CASE WHEN ? = 'updatedAt' AND ? = 'asc' THEN c.updated_at END ASC,
          CASE WHEN ? = 'updatedAt' AND ? = 'desc' THEN c.updated_at END DESC,
          CASE WHEN ? = 'priority' AND ? = 'asc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END ASC,
          CASE WHEN ? = 'priority' AND ? = 'desc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END DESC,
          CASE WHEN ? = 'status' AND ? = 'asc' THEN c.status END ASC,
          CASE WHEN ? = 'status' AND ? = 'desc' THEN c.status END DESC,
          c.created_at DESC,
          c.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(
        actor.id,
        likePattern,
        likePattern,
        likePattern,
        status,
        status,
        priority,
        priority,
        categoryId,
        categoryId,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        query.limit,
        offset,
      ) as ComplaintSummaryRow[];

    return { items: rows.map(mapComplaintSummary), total: countRow.total };
  }

  if (actor.role === 'faculty') {
    if (!actor.departmentId) {
      return { items: [], total: 0 };
    }
    const countRow = db
      .prepare(`
        SELECT COUNT(*) AS total
        FROM complaints c
        WHERE c.assigned_to = ?
          AND c.department_id = ?
          AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
          AND (? IS NULL OR c.status = ?)
          AND (? IS NULL OR c.priority = ?)
          AND (? IS NULL OR c.category_id = ?)
      `)
      .get(
        actor.id,
        actor.departmentId,
        likePattern,
        likePattern,
        likePattern,
        status,
        status,
        priority,
        priority,
        categoryId,
        categoryId,
      ) as { total: number };

    const rows = db
      .prepare(`
        SELECT
          c.id,
          c.ticket_ref,
          c.subject,
          c.status,
          c.priority,
          d.id AS department_id,
          d.code AS department_code,
          d.name AS department_name,
          cat.id AS category_id,
          cat.name AS category_name,
          c.assigned_to,
          u_ass.display_name AS assigned_to_name,
          c.created_at,
          c.updated_at
        FROM complaints c
        JOIN departments d ON d.id = c.department_id
        JOIN complaint_categories cat ON cat.id = c.category_id
        LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
        WHERE c.assigned_to = ?
          AND c.department_id = ?
          AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
          AND (? IS NULL OR c.status = ?)
          AND (? IS NULL OR c.priority = ?)
          AND (? IS NULL OR c.category_id = ?)
        ORDER BY
          CASE WHEN ? = 'createdAt' AND ? = 'asc' THEN c.created_at END ASC,
          CASE WHEN ? = 'createdAt' AND ? = 'desc' THEN c.created_at END DESC,
          CASE WHEN ? = 'updatedAt' AND ? = 'asc' THEN c.updated_at END ASC,
          CASE WHEN ? = 'updatedAt' AND ? = 'desc' THEN c.updated_at END DESC,
          CASE WHEN ? = 'priority' AND ? = 'asc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END ASC,
          CASE WHEN ? = 'priority' AND ? = 'desc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END DESC,
          CASE WHEN ? = 'status' AND ? = 'asc' THEN c.status END ASC,
          CASE WHEN ? = 'status' AND ? = 'desc' THEN c.status END DESC,
          c.created_at DESC,
          c.id DESC
        LIMIT ? OFFSET ?
      `)
      .all(
        actor.id,
        actor.departmentId,
        likePattern,
        likePattern,
        likePattern,
        status,
        status,
        priority,
        priority,
        categoryId,
        categoryId,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        sortBy,
        sortOrder,
        query.limit,
        offset,
      ) as ComplaintSummaryRow[];

    return { items: rows.map(mapComplaintSummary), total: countRow.total };
  }

  // HOD
  if (!actor.departmentId) {
    return { items: [], total: 0 };
  }
  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM complaints c
      WHERE c.department_id = ?
        AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
        AND (? IS NULL OR c.status = ?)
        AND (? IS NULL OR c.priority = ?)
        AND (? IS NULL OR c.category_id = ?)
    `)
    .get(
      actor.departmentId,
      likePattern,
      likePattern,
      likePattern,
      status,
      status,
      priority,
      priority,
      categoryId,
      categoryId,
    ) as { total: number };

  const rows = db
    .prepare(`
      SELECT
        c.id,
        c.ticket_ref,
        c.subject,
        c.status,
        c.priority,
        d.id AS department_id,
        d.code AS department_code,
        d.name AS department_name,
        cat.id AS category_id,
        cat.name AS category_name,
        c.assigned_to,
        u_ass.display_name AS assigned_to_name,
        c.created_at,
        c.updated_at
      FROM complaints c
      JOIN departments d ON d.id = c.department_id
      JOIN complaint_categories cat ON cat.id = c.category_id
      LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
      WHERE c.department_id = ?
        AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
        AND (? IS NULL OR c.status = ?)
        AND (? IS NULL OR c.priority = ?)
        AND (? IS NULL OR c.category_id = ?)
      ORDER BY
        CASE WHEN ? = 'createdAt' AND ? = 'asc' THEN c.created_at END ASC,
        CASE WHEN ? = 'createdAt' AND ? = 'desc' THEN c.created_at END DESC,
        CASE WHEN ? = 'updatedAt' AND ? = 'asc' THEN c.updated_at END ASC,
        CASE WHEN ? = 'updatedAt' AND ? = 'desc' THEN c.updated_at END DESC,
        CASE WHEN ? = 'priority' AND ? = 'asc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END ASC,
        CASE WHEN ? = 'priority' AND ? = 'desc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END DESC,
        CASE WHEN ? = 'status' AND ? = 'asc' THEN c.status END ASC,
        CASE WHEN ? = 'status' AND ? = 'desc' THEN c.status END DESC,
        c.created_at DESC,
        c.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(
      actor.departmentId,
      likePattern,
      likePattern,
      likePattern,
      status,
      status,
      priority,
      priority,
      categoryId,
      categoryId,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      sortBy,
      sortOrder,
      query.limit,
      offset,
    ) as ComplaintSummaryRow[];

  return { items: rows.map(mapComplaintSummary), total: countRow.total };
}

export function findScopedComplaintRow(
  db: DatabaseHandle,
  complaintId: string,
  actor: { id: string; role: 'student' | 'faculty' | 'hod'; departmentId: string | null },
): ScopedComplaintRow | null {
  if (actor.role === 'student') {
    const row = db
      .prepare(`
        SELECT
          c.id,
          c.ticket_ref,
          c.created_by,
          u_own.display_name AS created_by_name,
          c.department_id,
          d.code AS department_code,
          d.name AS department_name,
          c.category_id,
          cat.name AS category_name,
          c.assigned_to,
          u_ass.display_name AS assigned_to_name,
          c.subject,
          c.description,
          c.priority,
          c.status,
          c.resolved_at,
          c.created_at,
          c.updated_at
        FROM complaints c
        JOIN users u_own ON u_own.id = c.created_by
        JOIN departments d ON d.id = c.department_id
        JOIN complaint_categories cat ON cat.id = c.category_id
        LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
        WHERE c.id = ? AND c.created_by = ?
        LIMIT 1
      `)
      .get(complaintId, actor.id) as ScopedComplaintRow | undefined;

    return row ?? null;
  }

  if (actor.role === 'faculty') {
    if (!actor.departmentId) {
      return null;
    }
    const row = db
      .prepare(`
        SELECT
          c.id,
          c.ticket_ref,
          c.created_by,
          u_own.display_name AS created_by_name,
          c.department_id,
          d.code AS department_code,
          d.name AS department_name,
          c.category_id,
          cat.name AS category_name,
          c.assigned_to,
          u_ass.display_name AS assigned_to_name,
          c.subject,
          c.description,
          c.priority,
          c.status,
          c.resolved_at,
          c.created_at,
          c.updated_at
        FROM complaints c
        JOIN users u_own ON u_own.id = c.created_by
        JOIN departments d ON d.id = c.department_id
        JOIN complaint_categories cat ON cat.id = c.category_id
        LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
        WHERE c.id = ? AND c.assigned_to = ? AND c.department_id = ?
        LIMIT 1
      `)
      .get(complaintId, actor.id, actor.departmentId) as ScopedComplaintRow | undefined;

    return row ?? null;
  }

  // HOD
  if (!actor.departmentId) {
    return null;
  }
  const row = db
    .prepare(`
      SELECT
        c.id,
        c.ticket_ref,
        c.created_by,
        u_own.display_name AS created_by_name,
        c.department_id,
        d.code AS department_code,
        d.name AS department_name,
        c.category_id,
        cat.name AS category_name,
        c.assigned_to,
        u_ass.display_name AS assigned_to_name,
        c.subject,
        c.description,
        c.priority,
        c.status,
        c.resolved_at,
        c.created_at,
        c.updated_at
      FROM complaints c
      JOIN users u_own ON u_own.id = c.created_by
      JOIN departments d ON d.id = c.department_id
      JOIN complaint_categories cat ON cat.id = c.category_id
      LEFT JOIN users u_ass ON u_ass.id = c.assigned_to
      WHERE c.id = ? AND c.department_id = ?
      LIMIT 1
    `)
    .get(complaintId, actor.departmentId) as ScopedComplaintRow | undefined;

  return row ?? null;
}

export function listCommentsForComplaint(
  db: DatabaseHandle,
  complaintId: string,
  includeInternalStaff: boolean,
): CommentDto[] {
  const rows = includeInternalStaff
    ? (db
        .prepare(`
          SELECT
            cc.id,
            cc.author_id,
            u.display_name AS author_name,
            u.role AS author_role,
            cc.body,
            cc.visibility,
            cc.created_at
          FROM complaint_comments cc
          JOIN users u ON u.id = cc.author_id
          WHERE cc.complaint_id = ?
          ORDER BY cc.created_at ASC, cc.id ASC
        `)
        .all(complaintId) as CommentRow[])
    : (db
        .prepare(`
          SELECT
            cc.id,
            cc.author_id,
            u.display_name AS author_name,
            u.role AS author_role,
            cc.body,
            cc.visibility,
            cc.created_at
          FROM complaint_comments cc
          JOIN users u ON u.id = cc.author_id
          WHERE cc.complaint_id = ?
            AND cc.visibility = 'student_visible'
          ORDER BY cc.created_at ASC, cc.id ASC
        `)
        .all(complaintId) as CommentRow[]);

  return rows.map((row) => ({
    id: row.id,
    author: {
      id: row.author_id,
      displayName: row.author_name,
      role: row.author_role,
    },
    body: row.body,
    visibility: row.visibility,
    createdAt: row.created_at,
  }));
}

export function listStatusHistoryForComplaint(
  db: DatabaseHandle,
  complaintId: string,
): StatusHistoryDto[] {
  const rows = db
    .prepare(`
      SELECT
        h.id,
        h.old_status,
        h.new_status,
        h.reason,
        h.changed_by AS changed_by_id,
        u.display_name AS changed_by_name,
        h.created_at
      FROM complaint_status_history h
      JOIN users u ON u.id = h.changed_by
      WHERE h.complaint_id = ?
      ORDER BY h.created_at ASC, h.id ASC
    `)
    .all(complaintId) as StatusHistoryRow[];

  return rows.map((row) => ({
    id: row.id,
    oldStatus: row.old_status,
    newStatus: row.new_status,
    reason: row.reason,
    changedBy: {
      id: row.changed_by_id,
      displayName: row.changed_by_name,
    },
    createdAt: row.created_at,
  }));
}

export function hydrateComplaintDetail(
  db: DatabaseHandle,
  row: ScopedComplaintRow,
  includeInternalStaff: boolean,
): ComplaintDetailDto {
  return {
    id: row.id,
    ticketRef: row.ticket_ref,
    subject: row.subject,
    description: row.description,
    priority: row.priority,
    status: row.status,
    resolvedAt: row.resolved_at,
    department: {
      id: row.department_id,
      code: row.department_code,
      name: row.department_name,
    },
    category: {
      id: row.category_id,
      name: row.category_name,
    },
    createdBy: {
      id: row.created_by,
      displayName: row.created_by_name,
    },
    assignedTo:
      row.assigned_to && row.assigned_to_name
        ? { id: row.assigned_to, displayName: row.assigned_to_name }
        : null,
    comments: listCommentsForComplaint(db, row.id, includeInternalStaff),
    statusHistory: listStatusHistoryForComplaint(db, row.id),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function insertComment(
  db: DatabaseHandle,
  params: {
    id: string;
    complaintId: string;
    authorId: string;
    body: string;
    visibility: CommentVisibility;
    createdAt: string;
  },
): void {
  db.prepare(`
    INSERT INTO complaint_comments (
      id, complaint_id, author_id, body, visibility, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    params.id,
    params.complaintId,
    params.authorId,
    params.body,
    params.visibility,
    params.createdAt,
  );
}

export function updateComplaintTimestamp(
  db: DatabaseHandle,
  complaintId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE complaints
    SET updated_at = ?
    WHERE id = ?
  `).run(nowIso, complaintId);
}

export function updateComplaintMetadata(
  db: DatabaseHandle,
  params: {
    complaintId: string;
    departmentId: string;
    priority: ComplaintPriority;
    categoryId: string;
    nowIso: string;
  },
): void {
  db.prepare(`
    UPDATE complaints
    SET priority = ?,
        category_id = ?,
        updated_at = ?
    WHERE id = ? AND department_id = ?
  `).run(
    params.priority,
    params.categoryId,
    params.nowIso,
    params.complaintId,
    params.departmentId,
  );
}

export function hasPriorStudentVisibleComment(
  db: DatabaseHandle,
  complaintId: string,
): boolean {
  const row = db
    .prepare(`
      SELECT 1 AS found
      FROM complaint_comments
      WHERE complaint_id = ?
        AND visibility = 'student_visible'
      LIMIT 1
    `)
    .get(complaintId) as { found: number } | undefined;

  return row !== undefined;
}

export function updateComplaintStatus(
  db: DatabaseHandle,
  params: {
    complaintId: string;
    status: ComplaintStatus;
    resolvedAt: string | null;
    nowIso: string;
  },
): void {
  db.prepare(`
    UPDATE complaints
    SET status = ?,
        resolved_at = ?,
        updated_at = ?
    WHERE id = ?
  `).run(params.status, params.resolvedAt, params.nowIso, params.complaintId);
}

export function findDepartmentUserForAssignment(
  db: DatabaseHandle,
  userId: string,
  departmentId: string,
): { id: string; displayName: string; role: UserRole; isActive: boolean } | null {
  const row = db
    .prepare(`
      SELECT id, display_name, role, is_active
      FROM users
      WHERE id = ? AND department_id = ?
      LIMIT 1
    `)
    .get(userId, departmentId) as
    | { id: string; display_name: string; role: UserRole; is_active: number }
    | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    displayName: row.display_name,
    role: row.role,
    isActive: row.is_active === 1,
  };
}

export function assignComplaintToFaculty(
  db: DatabaseHandle,
  params: {
    complaintId: string;
    departmentId: string;
    facultyId: string;
    nextStatus: ComplaintStatus;
    nowIso: string;
  },
): void {
  db.prepare(`
    UPDATE complaints
    SET assigned_to = ?,
        status = ?,
        updated_at = ?
    WHERE id = ? AND department_id = ?
  `).run(
    params.facultyId,
    params.nextStatus,
    params.nowIso,
    params.complaintId,
    params.departmentId,
  );
}
