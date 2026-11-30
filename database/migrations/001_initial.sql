-- CampusDesk Initial Schema (9 Strict Application Tables, Indexes, Append-Only Triggers)
-- Authoritative source: docs/DATA_DICTIONARY.md v1.1

CREATE TABLE IF NOT EXISTS departments (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE CHECK (code = UPPER(code)),
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_departments_code ON departments(code);
CREATE INDEX IF NOT EXISTS idx_departments_active ON departments(is_active);

CREATE TABLE IF NOT EXISTS users (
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

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_role_dept ON users(role, department_id);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  token_hash TEXT NOT NULL UNIQUE,
  csrf_secret TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  revoked_at TEXT NULL
);

CREATE INDEX IF NOT EXISTS idx_sessions_token_hash ON sessions(token_hash);
CREATE INDEX IF NOT EXISTS idx_sessions_user_active ON sessions(user_id, revoked_at, expires_at);

CREATE TABLE IF NOT EXISTS complaint_categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_categories_active ON complaint_categories(is_active);

CREATE TABLE IF NOT EXISTS complaints (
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

CREATE INDEX IF NOT EXISTS idx_complaints_owner ON complaints(created_by, status);
CREATE INDEX IF NOT EXISTS idx_complaints_dept ON complaints(department_id, status);
CREATE INDEX IF NOT EXISTS idx_complaints_assignee ON complaints(assigned_to, status);
CREATE INDEX IF NOT EXISTS idx_complaints_ticket ON complaints(ticket_ref);

CREATE TABLE IF NOT EXISTS complaint_comments (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  author_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  body TEXT NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'student_visible' CHECK (visibility IN ('student_visible', 'internal_staff')),
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_comments_complaint ON complaint_comments(complaint_id, created_at);

CREATE TABLE IF NOT EXISTS complaint_status_history (
  id TEXT PRIMARY KEY,
  complaint_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  changed_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  old_status TEXT NULL CHECK (old_status IS NULL OR old_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')),
  new_status TEXT NOT NULL CHECK (new_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')),
  reason TEXT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_status_history_complaint ON complaint_status_history(complaint_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_status_history_no_update
BEFORE UPDATE ON complaint_status_history
BEGIN
  SELECT RAISE(ABORT, 'complaint_status_history is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_status_history_no_delete
BEFORE DELETE ON complaint_status_history
BEGIN
  SELECT RAISE(ABORT, 'complaint_status_history is append-only');
END;

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  resource_id TEXT NOT NULL REFERENCES complaints(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  read_at TEXT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_read ON notifications(user_id, read_at, created_at);

CREATE TABLE IF NOT EXISTS audit_events (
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

CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_events(created_at);
CREATE INDEX IF NOT EXISTS idx_audit_actor ON audit_events(actor_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_action ON audit_events(action, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_outcome ON audit_events(outcome, created_at);
CREATE INDEX IF NOT EXISTS idx_audit_target ON audit_events(target_type, target_id, created_at);

CREATE TRIGGER IF NOT EXISTS trg_audit_events_no_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_events_no_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only');
END;
