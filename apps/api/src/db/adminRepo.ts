import type {
  AdminMetricsDto,
  AdminUsersQuery,
  ComplaintDetailDto,
  ComplaintPriority,
  ComplaintStatus,
  ComplaintSummaryDto,
  DepartmentComplaintCountDto,
  SupportComplaintListQuery,
  UserDto,
  UserRole,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';
import { escapeLikePattern } from '../utils/sql.js';
import {
  hydrateComplaintDetail,
  type ScopedComplaintRow,
} from './complaintRepo.js';

interface UserRow {
  id: string;
  email: string;
  display_name: string;
  role: UserRole;
  department_id: string | null;
  dept_code: string | null;
  dept_name: string | null;
  is_active: number;
  support_access_enabled: number;
  created_at: string;
  updated_at: string;
}

interface SupportComplaintSummaryRow {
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

function mapUserRow(row: UserRow): UserDto {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    departmentId: row.department_id,
    department:
      row.department_id && row.dept_code && row.dept_name
        ? {
            id: row.department_id,
            code: row.dept_code,
            name: row.dept_name,
          }
        : null,
    isActive: row.is_active === 1,
    supportAccessEnabled: row.support_access_enabled === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function getAdminMetrics(db: DatabaseHandle): AdminMetricsDto {
  const usersByRole: Record<UserRole, number> = {
    student: 0,
    faculty: 0,
    hod: 0,
    admin: 0,
  };

  const roleRows = db
    .prepare(`
      SELECT role, COUNT(*) AS count
      FROM users
      GROUP BY role
    `)
    .all() as Array<{ role: UserRole; count: number }>;

  for (const row of roleRows) {
    usersByRole[row.role] = row.count;
  }

  const deptCounts = db
    .prepare(`
      SELECT
        COUNT(*) AS totalDepartments,
        SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END) AS activeDepartments
      FROM departments
    `)
    .get() as { totalDepartments: number; activeDepartments: number | null };

  const complaintsByStatus: Record<ComplaintStatus, number> = {
    submitted: 0,
    triaged: 0,
    assigned: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
    reopened: 0,
  };

  const statusRows = db
    .prepare(`
      SELECT status, COUNT(*) AS count
      FROM complaints
      GROUP BY status
    `)
    .all() as Array<{ status: ComplaintStatus; count: number }>;

  let totalComplaints = 0;
  for (const row of statusRows) {
    complaintsByStatus[row.status] = row.count;
    totalComplaints += row.count;
  }

  const complaintsByDepartment = db
    .prepare(`
      SELECT
        d.id AS departmentId,
        d.code AS code,
        d.name AS name,
        COUNT(c.id) AS count
      FROM departments d
      LEFT JOIN complaints c ON c.department_id = d.id
      GROUP BY d.id, d.code, d.name
      ORDER BY d.code ASC
    `)
    .all() as DepartmentComplaintCountDto[];

  return {
    usersByRole,
    totalDepartments: deptCounts.totalDepartments,
    activeDepartments: deptCounts.activeDepartments ?? 0,
    totalComplaints,
    complaintsByStatus,
    complaintsByDepartment,
  };
}

export function listUsers(
  db: DatabaseHandle,
  query: AdminUsersQuery,
): { items: UserDto[]; total: number } {
  const role = query.role ?? null;
  const isActiveParam =
    query.isActive !== undefined ? (query.isActive ? 1 : 0) : null;
  const offset = (query.page - 1) * query.limit;

  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM users u
      WHERE (? IS NULL OR u.role = ?)
        AND (? IS NULL OR u.is_active = ?)
    `)
    .get(role, role, isActiveParam, isActiveParam) as { total: number };

  const rows = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.role,
        u.department_id,
        d.code AS dept_code,
        d.name AS dept_name,
        u.is_active,
        u.support_access_enabled,
        u.created_at,
        u.updated_at
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE (? IS NULL OR u.role = ?)
        AND (? IS NULL OR u.is_active = ?)
      ORDER BY u.created_at DESC, u.id ASC
      LIMIT ? OFFSET ?
    `)
    .all(role, role, isActiveParam, isActiveParam, query.limit, offset) as UserRow[];

  return {
    items: rows.map(mapUserRow),
    total: countRow.total,
  };
}

export function findUserById(db: DatabaseHandle, id: string): UserDto | null {
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.role,
        u.department_id,
        d.code AS dept_code,
        d.name AS dept_name,
        u.is_active,
        u.support_access_enabled,
        u.created_at,
        u.updated_at
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.id = ?
      LIMIT 1
    `)
    .get(id) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function findUserByEmail(db: DatabaseHandle, email: string): UserDto | null {
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.role,
        u.department_id,
        d.code AS dept_code,
        d.name AS dept_name,
        u.is_active,
        u.support_access_enabled,
        u.created_at,
        u.updated_at
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.email = ?
      LIMIT 1
    `)
    .get(email) as UserRow | undefined;

  return row ? mapUserRow(row) : null;
}

export function insertUser(
  db: DatabaseHandle,
  params: {
    id: string;
    email: string;
    displayName: string;
    passwordHash: string;
    role: UserRole;
    departmentId: string | null;
    supportAccessEnabled: boolean;
    nowIso: string;
  },
): void {
  db.prepare(`
    INSERT INTO users (
      id, email, display_name, password_hash, role, department_id,
      is_active, support_access_enabled, failed_login_attempts, lockout_until,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, 1, ?, 0, NULL, ?, ?)
  `).run(
    params.id,
    params.email,
    params.displayName,
    params.passwordHash,
    params.role,
    params.departmentId,
    params.supportAccessEnabled ? 1 : 0,
    params.nowIso,
    params.nowIso,
  );
}

export function countActiveAssignmentsForFaculty(
  db: DatabaseHandle,
  facultyId: string,
): number {
  const row = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM complaints
      WHERE assigned_to = ?
        AND status IN ('assigned', 'in_progress')
    `)
    .get(facultyId) as { count: number };

  return row.count;
}

export function countOpenAssignedComplaintsForFaculty(
  db: DatabaseHandle,
  facultyId: string,
): number {
  const row = db
    .prepare(`
      SELECT COUNT(*) AS count
      FROM complaints
      WHERE assigned_to = ?
        AND status IN ('assigned', 'in_progress', 'reopened')
    `)
    .get(facultyId) as { count: number };

  return row.count;
}

export function updateUserRecord(
  db: DatabaseHandle,
  params: {
    id: string;
    displayName: string;
    role: UserRole;
    departmentId: string | null;
    isActive: boolean;
    supportAccessEnabled: boolean;
    passwordHash: string | null;
    nowIso: string;
  },
): void {
  if (params.passwordHash !== null) {
    db.prepare(`
      UPDATE users
      SET display_name = ?,
          role = ?,
          department_id = ?,
          is_active = ?,
          support_access_enabled = ?,
          password_hash = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      params.displayName,
      params.role,
      params.departmentId,
      params.isActive ? 1 : 0,
      params.supportAccessEnabled ? 1 : 0,
      params.passwordHash,
      params.nowIso,
      params.id,
    );
    return;
  }

  db.prepare(`
    UPDATE users
    SET display_name = ?,
        role = ?,
        department_id = ?,
        is_active = ?,
        support_access_enabled = ?,
        updated_at = ?
    WHERE id = ?
  `).run(
    params.displayName,
    params.role,
    params.departmentId,
    params.isActive ? 1 : 0,
    params.supportAccessEnabled ? 1 : 0,
    params.nowIso,
    params.id,
  );
}

export function listSupportComplaints(
  db: DatabaseHandle,
  query: SupportComplaintListQuery,
): { items: ComplaintSummaryDto[]; total: number } {
  const likePattern = query.q ? escapeLikePattern(query.q) : null;
  const status = query.status ?? null;
  const departmentId = query.departmentId ?? null;
  const offset = (query.page - 1) * query.limit;

  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM complaints c
      WHERE (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
        AND (? IS NULL OR c.status = ?)
        AND (? IS NULL OR c.department_id = ?)
    `)
    .get(
      likePattern,
      likePattern,
      likePattern,
      status,
      status,
      departmentId,
      departmentId,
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
      WHERE (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
        AND (? IS NULL OR c.status = ?)
        AND (? IS NULL OR c.department_id = ?)
      ORDER BY c.created_at DESC, c.id DESC
      LIMIT ? OFFSET ?
    `)
    .all(
      likePattern,
      likePattern,
      likePattern,
      status,
      status,
      departmentId,
      departmentId,
      query.limit,
      offset,
    ) as SupportComplaintSummaryRow[];

  const items: ComplaintSummaryDto[] = rows.map((row) => ({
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
  }));

  return { items, total: countRow.total };
}

export function findSupportComplaintDetailById(
  db: DatabaseHandle,
  complaintId: string,
): ComplaintDetailDto | null {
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
      WHERE c.id = ?
      LIMIT 1
    `)
    .get(complaintId) as ScopedComplaintRow | undefined;

  if (!row) {
    return null;
  }

  // Strictly excludes internal_staff comments in Admin support view (ADR-011)
  return hydrateComplaintDetail(db, row, false);
}
