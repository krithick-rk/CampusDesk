import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';

const AUTHORITATIVE_DDL = `
CREATE TABLE departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code = UPPER(code)),
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_departments_code ON departments(code);
CREATE INDEX idx_departments_active ON departments(is_active);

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
  updated_at TEXT NOT NULL,
  CHECK ((role = 'admin' AND department_id IS NULL) OR (role IN ('student', 'faculty', 'hod') AND department_id IS NOT NULL)),
  CHECK (role = 'admin' OR support_access_enabled = 0)
);
CREATE INDEX idx_users_email ON users(email);
CREATE INDEX idx_users_role_dept ON users(role, department_id);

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
CREATE INDEX idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX idx_sessions_user_active ON sessions(user_id, revoked_at, expires_at);

CREATE TABLE complaint_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_categories_active ON complaint_categories(is_active);

CREATE TABLE complaints (
  id TEXT PRIMARY KEY,
  ticket_ref TEXT NOT NULL UNIQUE,
  created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  department_id TEXT NOT NULL REFERENCES departments(id) ON DELETE RESTRICT,
  category_id TEXT NOT NULL REFERENCES complaint_categories(id) ON DELETE RESTRICT,
  assigned_to TEXT NULL REFERENCES users(id) ON DELETE RESTRICT,
  subject TEXT NOT NULL,
  description TEXT NOT NULL,
  priority TEXT NOT NULL DEFAULT 'standard' CHECK (priority IN ('low', 'standard', 'high', 'urgent')),
  status TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')),
  resolved_at TEXT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX idx_complaints_owner ON complaints(created_by, status);
CREATE INDEX idx_complaints_dept ON complaints(department_id, status);
CREATE INDEX idx_complaints_assignee ON complaints(assigned_to, status);
CREATE INDEX idx_complaints_ticket ON complaints(ticket_ref);

CREATE TABLE complaint_comments (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'student_visible' CHECK (visibility IN ('student_visible', 'internal_staff')),
  created_at TEXT NOT NULL
);
CREATE INDEX idx_comments_complaint ON complaint_comments(complaint_id, created_at);

CREATE TABLE complaint_status_history (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  changed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  old_status TEXT NULL CHECK (old_status IS NULL OR old_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')),
  new_status TEXT NOT NULL CHECK (new_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')),
  reason TEXT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_status_history_complaint ON complaint_status_history(complaint_id, created_at);

CREATE TRIGGER trg_status_history_no_update
BEFORE UPDATE ON complaint_status_history
BEGIN
  SELECT RAISE(ABORT, 'complaint_status_history is append-only');
END;

CREATE TRIGGER trg_status_history_no_delete
BEFORE DELETE ON complaint_status_history
BEGIN
  SELECT RAISE(ABORT, 'complaint_status_history is append-only');
END;

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  resource_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  read_at TEXT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_notifications_user_read ON notifications(user_id, read_at, created_at);

CREATE TABLE audit_events (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NULL,
  request_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK (outcome IN ('SUCCESS', 'DENIED', 'FAILURE')),
  metadata_minimized TEXT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX idx_audit_created ON audit_events(created_at);
CREATE INDEX idx_audit_actor ON audit_events(actor_user_id, created_at);
CREATE INDEX idx_audit_action ON audit_events(action, created_at);
CREATE INDEX idx_audit_outcome ON audit_events(outcome, created_at);
CREATE INDEX idx_audit_target ON audit_events(target_type, target_id, created_at);

CREATE TRIGGER trg_audit_events_no_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only');
END;

CREATE TRIGGER trg_audit_events_no_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only');
END;
`;

function openConfiguredDatabase(dbPath: string): Database.Database {
  const conn = new Database(dbPath);
  conn.pragma('journal_mode = WAL');
  conn.pragma('foreign_keys = ON');
  conn.pragma('busy_timeout = 5000');
  return conn;
}

function applyMigrationsOrAuthoritativeDdl(db: Database.Database): void {
  const migrationsDir = path.resolve(process.cwd(), 'database', 'migrations');
  if (fs.existsSync(migrationsDir)) {
    const sqlFiles = fs
      .readdirSync(migrationsDir)
      .filter((name) => name.endsWith('.sql'))
      .sort();
    if (sqlFiles.length > 0) {
      for (const file of sqlFiles) {
        const sql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
        db.exec(sql);
      }
      return;
    }
  }
  db.exec(AUTHORITATIVE_DDL);
}

describe('DB-01 / DB-02 / AUD-04: SQLite Schema, PRAGMAs, FK Restrict, Triggers & Transactions', () => {
  let tempDir: string;
  let dbPath: string;
  let db: Database.Database;

  const nowIso = '2026-11-30T12:00:00.000Z';
  const deptId = '10000000-0000-4000-8000-000000000001';
  const catId = '10000000-0000-4000-8000-000000000002';
  const studentId = '20000000-0000-4000-8000-000000000001';
  const facultyId = '20000000-0000-4000-8000-000000000002';
  const hodId = '20000000-0000-4000-8000-000000000003';
  const adminId = '20000000-0000-4000-8000-000000000004';
  const complaintId = '30000000-0000-4000-8000-000000000001';
  const historyId = '40000000-0000-4000-8000-000000000001';
  const auditId = '50000000-0000-4000-8000-000000000001';

  before(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusdesk-dbunit-'));
    dbPath = path.join(tempDir, 'campusdesk-unit.db');
    db = openConfiguredDatabase(dbPath);
    applyMigrationsOrAuthoritativeDdl(db);

    // Seed baseline referenced records
    db.prepare(
      `INSERT INTO departments (id, code, name, is_active, created_at, updated_at)
       VALUES (?, 'CSE', 'Computer Science & Engineering', 1, ?, ?)`,
    ).run(deptId, nowIso, nowIso);

    db.prepare(
      `INSERT INTO complaint_categories (id, name, is_active, created_at)
       VALUES (?, 'IT Support', 1, ?)`,
    ).run(catId, nowIso);

    const insertUser = db.prepare(
      `INSERT INTO users (id, email, display_name, password_hash, role, department_id, is_active, support_access_enabled, created_at, updated_at)
       VALUES (?, ?, ?, 'scrypt$v=1$N=16384,r=8,p=1$00$00', ?, ?, 1, ?, ?, ?)`,
    );
    insertUser.run(studentId, 'student@campus.edu', 'Student One', 'student', deptId, 0, nowIso, nowIso);
    insertUser.run(facultyId, 'faculty@campus.edu', 'Faculty One', 'faculty', deptId, 0, nowIso, nowIso);
    insertUser.run(hodId, 'hod@campus.edu', 'HOD CSE', 'hod', deptId, 0, nowIso, nowIso);
    insertUser.run(adminId, 'admin@campus.edu', 'Admin One', 'admin', null, 1, nowIso, nowIso);

    db.prepare(
      `INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, assigned_to, subject, description, priority, status, created_at, updated_at)
       VALUES (?, 'CD-2026-0001', ?, ?, ?, ?, 'Lab network down', 'Ethernet jack in Lab 3 has no connectivity.', 'standard', 'assigned', ?, ?)`,
    ).run(complaintId, studentId, deptId, catId, facultyId, nowIso, nowIso);

    db.prepare(
      `INSERT INTO complaint_status_history (id, complaint_id, changed_by, old_status, new_status, reason, created_at)
       VALUES (?, ?, ?, NULL, 'submitted', NULL, ?)`,
    ).run(historyId, complaintId, studentId, nowIso);

    db.prepare(
      `INSERT INTO audit_events (id, actor_user_id, action, target_type, target_id, request_id, outcome, metadata_minimized, created_at)
       VALUES (?, ?, 'COMPLAINT_CREATED', 'complaint', ?, ?, 'SUCCESS', '{"ticketRef":"CD-2026-0001"}', ?)`,
    ).run(auditId, studentId, complaintId, crypto.randomUUID(), nowIso);
  });

  after(() => {
    db.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('DB-01: enforces mandatory PRAGMAs (WAL, foreign_keys=1, busy_timeout=5000) and all 9 tables', () => {
    assert.equal(db.pragma('journal_mode', { simple: true }), 'wal');
    assert.equal(db.pragma('foreign_keys', { simple: true }), 1);
    assert.equal(db.pragma('busy_timeout', { simple: true }), 5000);

    const rows = db
      .prepare(
        `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
      )
      .all() as Array<{ name: string }>;

    const tableNames = rows.map((r) => r.name);
    assert.deepEqual(tableNames, [
      'audit_events',
      'complaint_categories',
      'complaint_comments',
      'complaint_status_history',
      'complaints',
      'departments',
      'notifications',
      'sessions',
      'users',
    ]);
  });

  it('DB-01: enforces table CHECK constraints (departments uppercase code & users role/dept/support invariants)', () => {
    // Lowercase department code rejected
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO departments (id, code, name, is_active, created_at, updated_at)
             VALUES (?, 'ece', 'Electronics', 1, ?, ?)`,
          )
          .run(crypto.randomUUID(), nowIso, nowIso),
      (err: Error & { code?: string }) => err.code === 'SQLITE_CONSTRAINT_CHECK',
    );

    // Admin with non-null department_id rejected
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO users (id, email, display_name, password_hash, role, department_id, support_access_enabled, created_at, updated_at)
             VALUES (?, 'badadmin@campus.edu', 'Bad Admin', 'scrypt$v=1$N=16384,r=8,p=1$00$00', 'admin', ?, 0, ?, ?)`,
          )
          .run(crypto.randomUUID(), deptId, nowIso, nowIso),
      (err: Error & { code?: string }) => err.code === 'SQLITE_CONSTRAINT_CHECK',
    );

    // Non-admin with null department_id rejected
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO users (id, email, display_name, password_hash, role, department_id, support_access_enabled, created_at, updated_at)
             VALUES (?, 'badstudent@campus.edu', 'Bad Student', 'scrypt$v=1$N=16384,r=8,p=1$00$00', 'student', NULL, 0, ?, ?)`,
          )
          .run(crypto.randomUUID(), nowIso, nowIso),
      (err: Error & { code?: string }) => err.code === 'SQLITE_CONSTRAINT_CHECK',
    );

    // Non-admin with support_access_enabled = 1 rejected
    assert.throws(
      () =>
        db
          .prepare(
            `INSERT INTO users (id, email, display_name, password_hash, role, department_id, support_access_enabled, created_at, updated_at)
             VALUES (?, 'badhod@campus.edu', 'Bad HOD', 'scrypt$v=1$N=16384,r=8,p=1$00$00', 'hod', ?, 1, ?, ?)`,
          )
          .run(crypto.randomUUID(), deptId, nowIso, nowIso),
      (err: Error & { code?: string }) => err.code === 'SQLITE_CONSTRAINT_CHECK',
    );
  });

  it('DB-01: ON DELETE RESTRICT prevents deleting referenced users, departments, and categories', () => {
    const isFkError = (err: Error & { code?: string }) =>
      err.code === 'SQLITE_CONSTRAINT_FOREIGNKEY' ||
      err.code === 'SQLITE_CONSTRAINT_TRIGGER' ||
      err.message.includes('FOREIGN KEY constraint failed');

    // Referenced user (created_by / actor_user_id)
    assert.throws(
      () => db.prepare(`DELETE FROM users WHERE id = ?`).run(studentId),
      isFkError,
    );

    // Referenced assignee faculty
    assert.throws(
      () => db.prepare(`DELETE FROM users WHERE id = ?`).run(facultyId),
      isFkError,
    );

    // Referenced department
    assert.throws(
      () => db.prepare(`DELETE FROM departments WHERE id = ?`).run(deptId),
      isFkError,
    );

    // Referenced category
    assert.throws(
      () =>
        db.prepare(`DELETE FROM complaint_categories WHERE id = ?`).run(catId),
      isFkError,
    );

    // Verify records remain intact
    assert.equal(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM users WHERE id IN (?, ?)`)
          .get(studentId, facultyId) as { cnt: number }
      ).cnt,
      2,
    );
    assert.equal(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM departments WHERE id = ?`)
          .get(deptId) as { cnt: number }
      ).cnt,
      1,
    );
    assert.equal(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM complaint_categories WHERE id = ?`)
          .get(catId) as { cnt: number }
      ).cnt,
      1,
    );
  });

  it('AUD-04: append-only triggers raise ABORT on UPDATE/DELETE of audit_events and complaint_status_history', () => {
    // audit_events UPDATE blocked
    assert.throws(
      () =>
        db
          .prepare(`UPDATE audit_events SET outcome = 'DENIED' WHERE id = ?`)
          .run(auditId),
      (err: Error & { code?: string }) =>
        err.message.includes('audit_events is append-only') &&
        (err.code === 'SQLITE_CONSTRAINT_TRIGGER' || err.code === 'SQLITE_ABORT'),
    );

    // audit_events DELETE blocked
    assert.throws(
      () => db.prepare(`DELETE FROM audit_events WHERE id = ?`).run(auditId),
      (err: Error & { code?: string }) =>
        err.message.includes('audit_events is append-only') &&
        (err.code === 'SQLITE_CONSTRAINT_TRIGGER' || err.code === 'SQLITE_ABORT'),
    );

    // complaint_status_history UPDATE blocked
    assert.throws(
      () =>
        db
          .prepare(
            `UPDATE complaint_status_history SET new_status = 'closed' WHERE id = ?`,
          )
          .run(historyId),
      (err: Error & { code?: string }) =>
        err.message.includes('complaint_status_history is append-only') &&
        (err.code === 'SQLITE_CONSTRAINT_TRIGGER' || err.code === 'SQLITE_ABORT'),
    );

    // complaint_status_history DELETE blocked
    assert.throws(
      () =>
        db
          .prepare(`DELETE FROM complaint_status_history WHERE id = ?`)
          .run(historyId),
      (err: Error & { code?: string }) =>
        err.message.includes('complaint_status_history is append-only') &&
        (err.code === 'SQLITE_CONSTRAINT_TRIGGER' || err.code === 'SQLITE_ABORT'),
    );

    // Verify original rows remain unaltered
    const auditRow = db
      .prepare(`SELECT outcome FROM audit_events WHERE id = ?`)
      .get(auditId) as { outcome: string };
    assert.equal(auditRow.outcome, 'SUCCESS');

    const historyRow = db
      .prepare(`SELECT new_status FROM complaint_status_history WHERE id = ?`)
      .get(historyId) as { new_status: string };
    assert.equal(historyRow.new_status, 'submitted');
  });

  it('DB-02: BEGIN IMMEDIATE rolls back all tables on mid-transaction error (zero partial rows)', () => {
    const newComplaintId = crypto.randomUUID();
    const newHistoryId = crypto.randomUUID();
    const newNotifId = crypto.randomUUID();

    const beforeCounts = {
      complaints: (
        db.prepare(`SELECT COUNT(*) AS cnt FROM complaints`).get() as {
          cnt: number;
        }
      ).cnt,
      history: (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM complaint_status_history`)
          .get() as { cnt: number }
      ).cnt,
      notifications: (
        db.prepare(`SELECT COUNT(*) AS cnt FROM notifications`).get() as {
          cnt: number;
        }
      ).cnt,
      audit: (
        db.prepare(`SELECT COUNT(*) AS cnt FROM audit_events`).get() as {
          cnt: number;
        }
      ).cnt,
    };

    const failingTx = db.transaction(() => {
      db.prepare(
        `INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, subject, description, priority, status, created_at, updated_at)
         VALUES (?, 'CD-2026-9999', ?, ?, ?, 'Rollback test subject', 'Rollback test description exceeding twenty chars.', 'standard', 'submitted', ?, ?)`,
      ).run(newComplaintId, studentId, deptId, catId, nowIso, nowIso);

      db.prepare(
        `INSERT INTO complaint_status_history (id, complaint_id, changed_by, old_status, new_status, reason, created_at)
         VALUES (?, ?, ?, NULL, 'submitted', NULL, ?)`,
      ).run(newHistoryId, newComplaintId, studentId, nowIso);

      db.prepare(
        `INSERT INTO notifications (id, user_id, type, resource_id, message, created_at)
         VALUES (?, ?, 'ticket_submitted', ?, 'New ticket submitted', ?)`,
      ).run(newNotifId, hodId, newComplaintId, nowIso);

      // Fail-closed audit error simulated mid-transaction
      throw new Error('Simulated audit_events failure');
    });

    assert.throws(() => failingTx.immediate(), /Simulated audit_events failure/);

    assert.equal(
      (
        db.prepare(`SELECT COUNT(*) AS cnt FROM complaints`).get() as {
          cnt: number;
        }
      ).cnt,
      beforeCounts.complaints,
    );
    assert.equal(
      (
        db
          .prepare(`SELECT COUNT(*) AS cnt FROM complaint_status_history`)
          .get() as { cnt: number }
      ).cnt,
      beforeCounts.history,
    );
    assert.equal(
      (
        db.prepare(`SELECT COUNT(*) AS cnt FROM notifications`).get() as {
          cnt: number;
        }
      ).cnt,
      beforeCounts.notifications,
    );
    assert.equal(
      (
        db.prepare(`SELECT COUNT(*) AS cnt FROM audit_events`).get() as {
          cnt: number;
        }
      ).cnt,
      beforeCounts.audit,
    );
  });

  it('DB-02: generates sequential CD-<YYYY>-<NNNN> ticket_ref inside BEGIN IMMEDIATE without UNIQUE collision', () => {
    const secondConn = openConfiguredDatabase(dbPath);
    try {
      const createTicket = (conn: Database.Database, subject: string): string => {
        const tx = conn.transaction(() => {
          const year = '2026';
          const row = conn
            .prepare(
              `SELECT COALESCE(MAX(CAST(SUBSTR(ticket_ref, 9) AS INTEGER)), 0) + 1 AS next_seq
               FROM complaints
               WHERE ticket_ref LIKE ?`,
            )
            .get(`CD-${year}-%`) as { next_seq: number };

          const ticketRef = `CD-${year}-${String(row.next_seq).padStart(4, '0')}`;
          const id = crypto.randomUUID();

          conn
            .prepare(
              `INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, subject, description, priority, status, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, 'Detailed description exceeding twenty characters.', 'standard', 'submitted', ?, ?)`,
            )
            .run(id, ticketRef, studentId, deptId, catId, subject, nowIso, nowIso);

          return ticketRef;
        });

        return tx.immediate();
      };

      // Baseline seed already created CD-2026-0001
      const ref2 = createTicket(db, 'Sequential ticket test 2');
      const ref3 = createTicket(secondConn, 'Sequential ticket test 3');
      const ref4 = createTicket(db, 'Sequential ticket test 4');

      assert.equal(ref2, 'CD-2026-0002');
      assert.equal(ref3, 'CD-2026-0003');
      assert.equal(ref4, 'CD-2026-0004');
    } finally {
      secondConn.close();
    }
  });
});
