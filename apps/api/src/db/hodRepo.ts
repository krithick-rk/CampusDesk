import type {
  ComplaintPriority,
  ComplaintStatus,
  HodFacultyDto,
  HodMetricsDto,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';

export function listActiveFacultyInDepartment(
  db: DatabaseHandle,
  departmentId: string,
): HodFacultyDto[] {
  return db
    .prepare(`
      SELECT id, display_name AS displayName, email
      FROM users
      WHERE role = 'faculty'
        AND is_active = 1
        AND department_id = ?
      ORDER BY display_name ASC
    `)
    .all(departmentId) as HodFacultyDto[];
}

export function getHodMetricsForDepartment(
  db: DatabaseHandle,
  departmentId: string,
): HodMetricsDto {
  const byStatus: Record<ComplaintStatus, number> = {
    submitted: 0,
    triaged: 0,
    assigned: 0,
    in_progress: 0,
    resolved: 0,
    closed: 0,
    reopened: 0,
  };

  const byPriority: Record<ComplaintPriority, number> = {
    low: 0,
    standard: 0,
    high: 0,
    urgent: 0,
  };

  const statusRows = db
    .prepare(`
      SELECT status, COUNT(*) AS count
      FROM complaints
      WHERE department_id = ?
      GROUP BY status
    `)
    .all(departmentId) as Array<{ status: ComplaintStatus; count: number }>;

  let totalComplaints = 0;
  let openBacklog = 0;
  for (const row of statusRows) {
    byStatus[row.status] = row.count;
    totalComplaints += row.count;
    if (row.status !== 'resolved' && row.status !== 'closed') {
      openBacklog += row.count;
    }
  }

  const priorityRows = db
    .prepare(`
      SELECT priority, COUNT(*) AS count
      FROM complaints
      WHERE department_id = ?
      GROUP BY priority
    `)
    .all(departmentId) as Array<{ priority: ComplaintPriority; count: number }>;

  for (const row of priorityRows) {
    byPriority[row.priority] = row.count;
  }

  const resolvedRows = db
    .prepare(`
      SELECT created_at, resolved_at
      FROM complaints
      WHERE department_id = ?
        AND resolved_at IS NOT NULL
    `)
    .all(departmentId) as Array<{ created_at: string; resolved_at: string }>;

  let averageResolutionHours: number | null = null;
  if (resolvedRows.length > 0) {
    let totalHours = 0;
    let validCount = 0;
    for (const row of resolvedRows) {
      const startMs = Date.parse(row.created_at);
      const endMs = Date.parse(row.resolved_at);
      if (!Number.isNaN(startMs) && !Number.isNaN(endMs) && endMs >= startMs) {
        totalHours += (endMs - startMs) / 3_600_000;
        validCount += 1;
      }
    }
    if (validCount > 0) {
      averageResolutionHours = Math.round((totalHours / validCount) * 100) / 100;
    }
  }

  return {
    departmentId,
    totalComplaints,
    openBacklog,
    byStatus,
    byPriority,
    averageResolutionHours,
  };
}
