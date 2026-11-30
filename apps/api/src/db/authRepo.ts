import type { UserRole } from '@campusdesk/shared';
import type { DatabaseHandle } from './connection.js';

export interface LoginUserRecord {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  role: UserRole;
  departmentId: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  isActive: boolean;
  supportAccessEnabled: boolean;
}

export interface SessionWithUserRecord {
  sessionId: string;
  csrfSecret: string;
  lastSeenAt: string;
  expiresAt: string;
  revokedAt: string | null;
  userId: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  departmentCode: string | null;
  departmentName: string | null;
  isActive: boolean;
  supportAccessEnabled: boolean;
}

interface LoginUserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  department_id: string | null;
  dept_code: string | null;
  dept_name: string | null;
  is_active: number;
  support_access_enabled: number;
}

interface SessionWithUserRow {
  session_id: string;
  csrf_secret: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
  user_id: string;
  email: string;
  display_name: string;
  role: UserRole;
  department_id: string | null;
  dept_code: string | null;
  dept_name: string | null;
  is_active: number;
  support_access_enabled: number;
}

export function findUserForLoginByEmail(
  db: DatabaseHandle,
  normalizedEmail: string,
): LoginUserRecord | null {
  const row = db
    .prepare(`
      SELECT
        u.id,
        u.email,
        u.display_name,
        u.password_hash,
        u.role,
        u.department_id,
        d.code AS dept_code,
        d.name AS dept_name,
        u.is_active,
        u.support_access_enabled
      FROM users u
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE u.email = ?
      LIMIT 1
    `)
    .get(normalizedEmail) as LoginUserRow | undefined;

  if (!row) {
    return null;
  }

  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    passwordHash: row.password_hash,
    role: row.role,
    departmentId: row.department_id,
    departmentCode: row.dept_code,
    departmentName: row.dept_name,
    isActive: row.is_active === 1,
    supportAccessEnabled: row.support_access_enabled === 1,
  };
}

export function incrementFailedLoginAttempts(
  db: DatabaseHandle,
  userId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE users
    SET failed_login_attempts = failed_login_attempts + 1,
        updated_at = ?
    WHERE id = ?
  `).run(nowIso, userId);
}

export function resetFailedLoginAttempts(
  db: DatabaseHandle,
  userId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE users
    SET failed_login_attempts = 0,
        lockout_until = NULL,
        updated_at = ?
    WHERE id = ?
  `).run(nowIso, userId);
}

export function createSession(
  db: DatabaseHandle,
  params: {
    id: string;
    tokenHash: string;
    csrfSecret: string;
    userId: string;
    createdAt: string;
    lastSeenAt: string;
    expiresAt: string;
  },
): void {
  db.prepare(`
    INSERT INTO sessions (
      id, token_hash, csrf_secret, user_id,
      created_at, last_seen_at, expires_at, revoked_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, NULL)
  `).run(
    params.id,
    params.tokenHash,
    params.csrfSecret,
    params.userId,
    params.createdAt,
    params.lastSeenAt,
    params.expiresAt,
  );
}

export function revokeSessionByTokenHash(
  db: DatabaseHandle,
  tokenHash: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE sessions
    SET revoked_at = ?
    WHERE token_hash = ? AND revoked_at IS NULL
  `).run(nowIso, tokenHash);
}

export function revokeSessionById(
  db: DatabaseHandle,
  sessionId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE sessions
    SET revoked_at = ?
    WHERE id = ? AND revoked_at IS NULL
  `).run(nowIso, sessionId);
}

export function revokeAllSessionsForUser(
  db: DatabaseHandle,
  userId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE sessions
    SET revoked_at = ?
    WHERE user_id = ? AND revoked_at IS NULL
  `).run(nowIso, userId);
}

export function findSessionWithUserByTokenHash(
  db: DatabaseHandle,
  tokenHash: string,
): SessionWithUserRecord | null {
  const row = db
    .prepare(`
      SELECT
        s.id AS session_id,
        s.csrf_secret,
        s.last_seen_at,
        s.expires_at,
        s.revoked_at,
        u.id AS user_id,
        u.email,
        u.display_name,
        u.role,
        u.department_id,
        d.code AS dept_code,
        d.name AS dept_name,
        u.is_active,
        u.support_access_enabled
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      LEFT JOIN departments d ON d.id = u.department_id
      WHERE s.token_hash = ?
      LIMIT 1
    `)
    .get(tokenHash) as SessionWithUserRow | undefined;

  if (!row) {
    return null;
  }

  return {
    sessionId: row.session_id,
    csrfSecret: row.csrf_secret,
    lastSeenAt: row.last_seen_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    userId: row.user_id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    departmentId: row.department_id,
    departmentCode: row.dept_code,
    departmentName: row.dept_name,
    isActive: row.is_active === 1,
    supportAccessEnabled: row.support_access_enabled === 1,
  };
}

export function touchSessionLastSeen(
  db: DatabaseHandle,
  sessionId: string,
  nowIso: string,
): void {
  db.prepare(`
    UPDATE sessions
    SET last_seen_at = ?
    WHERE id = ? AND revoked_at IS NULL
  `).run(nowIso, sessionId);
}
