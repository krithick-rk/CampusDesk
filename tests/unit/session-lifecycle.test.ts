import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const ABSOLUTE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
const LAST_SEEN_THROTTLE_MS = 60 * 1000;

interface SessionRow {
  session_id: string;
  user_id: string;
  csrf_secret: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
  user_is_active: number;
}

type SessionValidationResult =
  | {
      valid: true;
      sessionId: string;
      userId: string;
      lastSeenUpdated: boolean;
    }
  | {
      valid: false;
      code: 'UNAUTHENTICATED';
    };

function validateAndTouchSession(
  db: Database.Database,
  rawToken: string,
  nowMs: number,
): SessionValidationResult {
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');

  const row = db
    .prepare(
      `SELECT
         s.id AS session_id,
         s.user_id AS user_id,
         s.csrf_secret AS csrf_secret,
         s.created_at AS created_at,
         s.last_seen_at AS last_seen_at,
         s.expires_at AS expires_at,
         s.revoked_at AS revoked_at,
         u.is_active AS user_is_active
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .get(tokenHash) as SessionRow | undefined;

  if (!row || row.revoked_at !== null || row.user_is_active !== 1) {
    return { valid: false, code: 'UNAUTHENTICATED' };
  }

  const lastSeenMs = Date.parse(row.last_seen_at);
  const expiresAtMs = Date.parse(row.expires_at);
  if (Number.isNaN(lastSeenMs) || Number.isNaN(expiresAtMs)) {
    return { valid: false, code: 'UNAUTHENTICATED' };
  }

  // Absolute timeout: hard cutoff at 8h (now < expires_at)
  if (nowMs >= expiresAtMs) {
    return { valid: false, code: 'UNAUTHENTICATED' };
  }

  // Idle timeout: 30 minutes (now - last_seen_at <= 30m)
  const idleMs = nowMs - lastSeenMs;
  if (idleMs < 0 || idleMs > IDLE_TIMEOUT_MS) {
    return { valid: false, code: 'UNAUTHENTICATED' };
  }

  // Throttle last_seen_at DB writes to >= 60s intervals
  let lastSeenUpdated = false;
  if (idleMs >= LAST_SEEN_THROTTLE_MS) {
    db.prepare(`UPDATE sessions SET last_seen_at = ? WHERE id = ?`).run(
      new Date(nowMs).toISOString(),
      row.session_id,
    );
    lastSeenUpdated = true;
  }

  return {
    valid: true,
    sessionId: row.session_id,
    userId: row.user_id,
    lastSeenUpdated,
  };
}

describe('AUTH-09: Deterministic Session Lifecycle & last_seen_at Throttle', () => {
  let tempDir: string;
  let dbPath: string;
  let db: Database.Database;

  const deptId = '10000000-0000-4000-8000-000000000001';
  const activeUserId = '20000000-0000-4000-8000-000000000001';
  const suspendedUserId = '20000000-0000-4000-8000-000000000002';

  before(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusdesk-auth09-'));
    dbPath = path.join(tempDir, 'session-lifecycle.db');
    db = new Database(dbPath);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    db.pragma('busy_timeout = 5000');

    db.exec(`
      CREATE TABLE departments (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL UNIQUE CHECK (code = UPPER(code)),
        name TEXT NOT NULL UNIQUE,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'hod', 'admin')),
        department_id TEXT NULL REFERENCES departments(id) ON DELETE RESTRICT,
        is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
        support_access_enabled INTEGER NOT NULL DEFAULT 0 CHECK (support_access_enabled IN (0, 1)),
        failed_login_attempts INTEGER NOT NULL DEFAULT 0 CHECK (failed_login_attempts >= 0),
        lockout_until TEXT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        token_hash TEXT NOT NULL UNIQUE,
        csrf_secret TEXT NOT NULL,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        last_seen_at TEXT NOT NULL,
        expires_at TEXT NOT NULL,
        revoked_at TEXT NULL
      );
    `);

    const seedTime = '2026-11-30T08:00:00.000Z';
    db.prepare(
      `INSERT INTO departments (id, code, name, is_active, created_at, updated_at)
       VALUES (?, 'CSE', 'Computer Science', 1, ?, ?)`,
    ).run(deptId, seedTime, seedTime);

    db.prepare(
      `INSERT INTO users (id, email, display_name, password_hash, role, department_id, is_active, support_access_enabled, created_at, updated_at)
       VALUES (?, 'student@campus.edu', 'Student One', 'scrypt$v=1$N=16384,r=8,p=1$00$00', 'student', ?, 1, 0, ?, ?)`,
    ).run(activeUserId, deptId, seedTime, seedTime);

    db.prepare(
      `INSERT INTO users (id, email, display_name, password_hash, role, department_id, is_active, support_access_enabled, created_at, updated_at)
       VALUES (?, 'suspended@campus.edu', 'Suspended Student', 'scrypt$v=1$N=16384,r=8,p=1$00$00', 'student', ?, 0, 0, ?, ?)`,
    ).run(suspendedUserId, deptId, seedTime, seedTime);
  });

  after(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  function insertSession(params: {
    userId: string;
    createdAtMs: number;
    lastSeenAtMs?: number;
    revokedAtMs?: number | null;
  }): { sessionId: string; rawToken: string } {
    const sessionId = crypto.randomUUID();
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const csrfSecret = crypto.randomBytes(32).toString('hex');
    const lastSeenAtMs = params.lastSeenAtMs ?? params.createdAtMs;
    const expiresAtMs = params.createdAtMs + ABSOLUTE_TIMEOUT_MS;

    db.prepare(
      `INSERT INTO sessions (id, token_hash, csrf_secret, user_id, created_at, last_seen_at, expires_at, revoked_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      sessionId,
      tokenHash,
      csrfSecret,
      params.userId,
      new Date(params.createdAtMs).toISOString(),
      new Date(lastSeenAtMs).toISOString(),
      new Date(expiresAtMs).toISOString(),
      params.revokedAtMs !== undefined && params.revokedAtMs !== null
        ? new Date(params.revokedAtMs).toISOString()
        : null,
    );

    return { sessionId, rawToken };
  }

  function getLastSeenIso(sessionId: string): string {
    const row = db
      .prepare(`SELECT last_seen_at FROM sessions WHERE id = ?`)
      .get(sessionId) as { last_seen_at: string };
    return row.last_seen_at;
  }

  it('enforces exact 30-minute idle timeout boundary (30m valid vs 30m + 1ms expired)', () => {
    const t0 = Date.parse('2026-11-30T09:00:00.000Z');
    const s1 = insertSession({ userId: activeUserId, createdAtMs: t0 });
    const s2 = insertSession({ userId: activeUserId, createdAtMs: t0 });

    // Exactly 30m -> valid (and triggers last_seen_at update since >= 60s)
    const atBoundary = validateAndTouchSession(
      db,
      s1.rawToken,
      t0 + IDLE_TIMEOUT_MS,
    );
    assert.equal(atBoundary.valid, true);
    if (atBoundary.valid) {
      assert.equal(atBoundary.lastSeenUpdated, true);
    }
    assert.equal(
      getLastSeenIso(s1.sessionId),
      new Date(t0 + IDLE_TIMEOUT_MS).toISOString(),
    );

    // 30m + 1ms -> expired, no DB write
    const overBoundary = validateAndTouchSession(
      db,
      s2.rawToken,
      t0 + IDLE_TIMEOUT_MS + 1,
    );
    assert.deepEqual(overBoundary, { valid: false, code: 'UNAUTHENTICATED' });
    assert.equal(getLastSeenIso(s2.sessionId), new Date(t0).toISOString());
  });

  it('enforces exact 8-hour absolute timeout boundary (8h - 1ms valid vs 8h expired)', () => {
    const t0 = Date.parse('2026-11-30T10:00:00.000Z');
    // Keep last_seen_at fresh (7h50m after t0) so only absolute timeout is tested
    const freshLastSeen = t0 + ABSOLUTE_TIMEOUT_MS - 10 * 60 * 1000;
    const s1 = insertSession({
      userId: activeUserId,
      createdAtMs: t0,
      lastSeenAtMs: freshLastSeen,
    });
    const s2 = insertSession({
      userId: activeUserId,
      createdAtMs: t0,
      lastSeenAtMs: freshLastSeen,
    });

    // 8h - 1ms -> valid
    const beforeCutoff = validateAndTouchSession(
      db,
      s1.rawToken,
      t0 + ABSOLUTE_TIMEOUT_MS - 1,
    );
    assert.equal(beforeCutoff.valid, true);

    // Exact 8h -> expired
    const atCutoff = validateAndTouchSession(
      db,
      s2.rawToken,
      t0 + ABSOLUTE_TIMEOUT_MS,
    );
    assert.deepEqual(atCutoff, { valid: false, code: 'UNAUTHENTICATED' });
    assert.equal(
      getLastSeenIso(s2.sessionId),
      new Date(freshLastSeen).toISOString(),
    );
  });

  it('rejects revoked sessions and sessions belonging to suspended users', () => {
    const t0 = Date.parse('2026-11-30T11:00:00.000Z');
    const revoked = insertSession({
      userId: activeUserId,
      createdAtMs: t0,
      revokedAtMs: t0 + 5_000,
    });
    const suspended = insertSession({
      userId: suspendedUserId,
      createdAtMs: t0,
    });

    assert.deepEqual(validateAndTouchSession(db, revoked.rawToken, t0 + 10_000), {
      valid: false,
      code: 'UNAUTHENTICATED',
    });
    assert.deepEqual(
      validateAndTouchSession(db, suspended.rawToken, t0 + 10_000),
      {
        valid: false,
        code: 'UNAUTHENTICATED',
      },
    );
  });

  it('throttles last_seen_at SQLite writes at exact 60s boundary (< 60s skips write, >= 60s writes)', () => {
    const t0 = Date.parse('2026-11-30T12:00:00.000Z');
    const { sessionId, rawToken } = insertSession({
      userId: activeUserId,
      createdAtMs: t0,
    });

    // t0 + 30s (< 60s) -> valid, NO DB write
    const at30s = validateAndTouchSession(db, rawToken, t0 + 30_000);
    assert.deepEqual(at30s, {
      valid: true,
      sessionId,
      userId: activeUserId,
      lastSeenUpdated: false,
    });
    assert.equal(getLastSeenIso(sessionId), new Date(t0).toISOString());

    // t0 + 59_999ms (< 60s) -> valid, NO DB write
    const at59999ms = validateAndTouchSession(db, rawToken, t0 + 59_999);
    assert.deepEqual(at59999ms, {
      valid: true,
      sessionId,
      userId: activeUserId,
      lastSeenUpdated: false,
    });
    assert.equal(getLastSeenIso(sessionId), new Date(t0).toISOString());

    // t0 + 60_000ms (>= 60s) -> valid, UPDATES last_seen_at in DB
    const at60s = validateAndTouchSession(db, rawToken, t0 + 60_000);
    assert.deepEqual(at60s, {
      valid: true,
      sessionId,
      userId: activeUserId,
      lastSeenUpdated: true,
    });
    assert.equal(
      getLastSeenIso(sessionId),
      new Date(t0 + 60_000).toISOString(),
    );

    // t0 + 90_000ms (30s after t0+60s) -> valid, NO DB write
    const at90s = validateAndTouchSession(db, rawToken, t0 + 90_000);
    assert.deepEqual(at90s, {
      valid: true,
      sessionId,
      userId: activeUserId,
      lastSeenUpdated: false,
    });
    assert.equal(
      getLastSeenIso(sessionId),
      new Date(t0 + 60_000).toISOString(),
    );
  });
});
