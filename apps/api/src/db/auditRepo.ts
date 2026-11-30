import crypto from 'node:crypto';
import type {
  AuditAction,
  AuditEventDto,
  AuditEventsQuery,
  AuditOutcome,
  AuditTargetType,
} from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';
import { parseMetadataJson } from '../utils/sql.js';

export interface InsertAuditEventInput {
  actorUserId: string | null;
  action: AuditAction | string;
  targetType: AuditTargetType;
  targetId: string | null;
  requestId: string;
  outcome: AuditOutcome;
  metadataMinimized?: Record<string, unknown> | null;
  createdAt?: string;
}

interface AuditEventRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  target_type: AuditTargetType;
  target_id: string | null;
  request_id: string;
  outcome: AuditOutcome;
  metadata_minimized: string | null;
  created_at: string;
}

export function insertAuditEvent(db: DatabaseHandle, input: InsertAuditEventInput): string {
  const id = crypto.randomUUID();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const metadataStr =
    input.metadataMinimized !== undefined && input.metadataMinimized !== null
      ? JSON.stringify(input.metadataMinimized)
      : null;

  db.prepare(`
    INSERT INTO audit_events (
      id, actor_user_id, action, target_type, target_id,
      request_id, outcome, metadata_minimized, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    input.actorUserId,
    input.action,
    input.targetType,
    input.targetId,
    input.requestId,
    input.outcome,
    metadataStr,
    createdAt,
  );

  return id;
}

/**
 * Fail-safe security denial audit logger (docs/SECURITY_DESIGN.md §8.3):
 * Never masks or replaces the HTTP 401/403/404/429 denial response if DB write fails.
 */
export function recordBestEffortAudit(db: DatabaseHandle, input: InsertAuditEventInput): void {
  try {
    insertAuditEvent(db, input);
  } catch (err) {
    console.error(
      `[audit-fail-safe] requestId=${input.requestId} action=${input.action} error=${
        err instanceof Error ? err.message : 'unknown'
      }`,
    );
  }
}

export function listAuditEvents(
  db: DatabaseHandle,
  query: AuditEventsQuery,
): { items: AuditEventDto[]; total: number } {
  const actorUserId = query.actorUserId ?? null;
  const action = query.action ?? null;
  const targetType = query.targetType ?? null;
  const targetId = query.targetId ?? null;
  const outcome = query.outcome ?? null;
  const fromBound = query.from ?? null;
  const toBound =
    query.to !== undefined
      ? query.to.length === 10
        ? `${query.to}T23:59:59.999Z`
        : query.to
      : null;

  const offset = (query.page - 1) * query.limit;

  const countRow = db
    .prepare(`
      SELECT COUNT(*) AS total
      FROM audit_events
      WHERE (? IS NULL OR actor_user_id = ?)
        AND (? IS NULL OR action = ?)
        AND (? IS NULL OR target_type = ?)
        AND (? IS NULL OR target_id = ?)
        AND (? IS NULL OR outcome = ?)
        AND (? IS NULL OR created_at >= ?)
        AND (? IS NULL OR created_at <= ?)
    `)
    .get(
      actorUserId,
      actorUserId,
      action,
      action,
      targetType,
      targetType,
      targetId,
      targetId,
      outcome,
      outcome,
      fromBound,
      fromBound,
      toBound,
      toBound,
    ) as { total: number };

  const rows = db
    .prepare(`
      SELECT
        id, actor_user_id, action, target_type, target_id,
        request_id, outcome, metadata_minimized, created_at
      FROM audit_events
      WHERE (? IS NULL OR actor_user_id = ?)
        AND (? IS NULL OR action = ?)
        AND (? IS NULL OR target_type = ?)
        AND (? IS NULL OR target_id = ?)
        AND (? IS NULL OR outcome = ?)
        AND (? IS NULL OR created_at >= ?)
        AND (? IS NULL OR created_at <= ?)
      ORDER BY created_at DESC, id DESC
      LIMIT ? OFFSET ?
    `)
    .all(
      actorUserId,
      actorUserId,
      action,
      action,
      targetType,
      targetType,
      targetId,
      targetId,
      outcome,
      outcome,
      fromBound,
      fromBound,
      toBound,
      toBound,
      query.limit,
      offset,
    ) as AuditEventRow[];

  const items: AuditEventDto[] = rows.map((row) => ({
    id: row.id,
    actorUserId: row.actor_user_id,
    action: row.action,
    targetType: row.target_type,
    targetId: row.target_id,
    requestId: row.request_id,
    outcome: row.outcome,
    metadataMinimized: parseMetadataJson(row.metadata_minimized),
    createdAt: row.created_at,
  }));

  return {
    items,
    total: countRow.total,
  };
}
