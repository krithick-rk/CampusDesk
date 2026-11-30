# CampusDesk — Data Dictionary & Relational Schema

**Document Version:** 1.1  
**Database Engine:** SQLite 3 (`better-sqlite3` `^13.2.0` — prebuilt N-API Windows x64 binary verified in Phase 1A R2, SQLite `3.54.1`)  
**Storage Encoding:** UTF-8  
**Mandatory Connection Pragmas (Secure & Lab DBs):**
```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

---

## 1. Relational Entity Overview

CampusDesk preserves a strict **9-table schema** across both `data/campusdesk-secure.db` and `data/campusdesk-lab.db`.

```mermaid
erDiagram
    DEPARTMENTS ||--o{ USERS : "employs / enrolls"
    DEPARTMENTS ||--o{ COMPLAINTS : "scoped to"
    USERS ||--o{ SESSIONS : "authenticates"
    USERS ||--o{ COMPLAINTS : "creates (student)"
    USERS ||--o{ COMPLAINTS : "assigned to (faculty)"
    COMPLAINT_CATEGORIES ||--o{ COMPLAINTS : "categorizes"
    COMPLAINTS ||--o{ COMPLAINT_COMMENTS : "contains"
    USERS ||--o{ COMPLAINT_COMMENTS : "authors"
    COMPLAINTS ||--o{ COMPLAINT_STATUS_HISTORY : "tracks"
    USERS ||--o{ COMPLAINT_STATUS_HISTORY : "transitions"
    USERS ||--o{ NOTIFICATIONS : "receives"
    COMPLAINTS ||--o{ NOTIFICATIONS : "references"
    USERS ||--o{ AUDIT_EVENTS : "triggers"

    DEPARTMENTS {
        TEXT id PK
        TEXT code UK
        TEXT name UK
        INTEGER is_active
        TEXT created_at
        TEXT updated_at
    }

    USERS {
        TEXT id PK
        TEXT email UK
        TEXT display_name
        TEXT password_hash
        TEXT role
        TEXT department_id FK
        INTEGER is_active
        INTEGER support_access_enabled
        INTEGER failed_login_attempts
        TEXT lockout_until
        TEXT created_at
        TEXT updated_at
    }

    SESSIONS {
        TEXT id PK
        TEXT token_hash UK
        TEXT csrf_secret
        TEXT user_id FK
        TEXT created_at
        TEXT last_seen_at
        TEXT expires_at
        TEXT revoked_at
    }

    COMPLAINT_CATEGORIES {
        TEXT id PK
        TEXT name UK
        INTEGER is_active
        TEXT created_at
    }

    COMPLAINTS {
        TEXT id PK
        TEXT ticket_ref UK
        TEXT created_by FK
        TEXT department_id FK
        TEXT category_id FK
        TEXT assigned_to FK
        TEXT subject
        TEXT description
        TEXT priority
        TEXT status
        TEXT resolved_at
        TEXT created_at
        TEXT updated_at
    }

    COMPLAINT_COMMENTS {
        TEXT id PK
        TEXT complaint_id FK
        TEXT author_id FK
        TEXT body
        TEXT visibility
        TEXT created_at
    }

    COMPLAINT_STATUS_HISTORY {
        TEXT id PK
        TEXT complaint_id FK
        TEXT changed_by FK
        TEXT old_status
        TEXT new_status
        TEXT reason
        TEXT created_at
    }

    NOTIFICATIONS {
        TEXT id PK
        TEXT user_id FK
        TEXT type
        TEXT resource_id FK
        TEXT message
        TEXT read_at
        TEXT created_at
    }

    AUDIT_EVENTS {
        TEXT id PK
        TEXT actor_user_id FK
        TEXT action
        TEXT target_type
        TEXT target_id
        TEXT request_id
        TEXT outcome
        TEXT metadata_minimized
        TEXT created_at
    }
```

---

## 2. Table Specifications

### 2.1 `departments`
Stores academic and administrative university departments. Departments are soft-deactivated via `is_active = 0` rather than deleted.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Canonical UUIDv4 identifier. |
| `code` | TEXT | NOT NULL, UNIQUE, CHECK (`code = UPPER(code)`) | Unique uppercase display/seed reference code (e.g., `CSE`, `ECE`, `FAC`, `IT`). Never interchangeable with `id` in API FKs. |
| `name` | TEXT | NOT NULL, UNIQUE | Full department title (e.g., `Computer Science & Engineering`). |
| `is_active` | INTEGER | NOT NULL DEFAULT 1, CHECK (`is_active IN (0, 1)`) | Boolean flag (`0` = inactive, `1` = active). |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |
| `updated_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_departments_code` ON (`code`)
- `idx_departments_active` ON (`is_active`)

---

### 2.2 `users`
Accounts across Student, Faculty, HOD, and Administrator personas. Accounts are soft-suspended via `is_active = 0` and never hard-deleted so historical complaint and audit trails remain intact.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Canonical UUIDv4 identifier. |
| `email` | TEXT | NOT NULL, UNIQUE | Normalized lowercase synthetic email (`student@campus.edu`). |
| `display_name` | TEXT | NOT NULL | Full display name of the user. |
| `password_hash` | TEXT | NOT NULL | Salted, parameter-versioned `scrypt` hash string. |
| `role` | TEXT | NOT NULL, CHECK (`role IN ('student', 'faculty', 'hod', 'admin')`) | Authoritative user role. |
| `department_id` | TEXT | NULL, FK(`departments.id` ON DELETE RESTRICT) | Department UUIDv4. `NULL` for `admin`; required for `student`, `faculty`, `hod`. |
| `is_active` | INTEGER | NOT NULL DEFAULT 1, CHECK (`is_active IN (0, 1)`) | Account status flag (`0` = suspended, `1` = active). |
| `support_access_enabled` | INTEGER | NOT NULL DEFAULT 0, CHECK (`support_access_enabled IN (0, 1)`) | Separate explicit permission flag allowing designated `admin` support investigations via audited support endpoints. |
| `failed_login_attempts` | INTEGER | NOT NULL DEFAULT 0, CHECK (`failed_login_attempts >= 0`) | Internal counter for failed login telemetry. |
| `lockout_until` | TEXT | NULL | Optional ISO 8601 internal lockout timestamp (never surfaced via timing or `429` enumeration oracle). |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |
| `updated_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |

*Table-Level `CHECK` Invariants:*
- `CHECK ((role = 'admin' AND department_id IS NULL) OR (role IN ('student', 'faculty', 'hod') AND department_id IS NOT NULL))`
- `CHECK (role = 'admin' OR support_access_enabled = 0)`

*Indexes:*
- `idx_users_email` ON (`email`)
- `idx_users_role_dept` ON (`role`, `department_id`)

---

### 2.3 `sessions`
Server-side active sessions for authenticated users.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | UUIDv4 session record identifier. |
| `token_hash` | TEXT | NOT NULL, UNIQUE | SHA-256 hash of the 256-bit random cookie bearer token. |
| `csrf_secret` | TEXT | NOT NULL | 256-bit (64-char) random hex secret bound to the session; used to derive per-session CSRF token (`HMAC-SHA256(csrf_secret, id)`). |
| `user_id` | TEXT | NOT NULL, FK(`users.id` ON DELETE CASCADE) | Owning user account. |
| `created_at` | TEXT | NOT NULL | Session initialization ISO 8601 UTC timestamp. |
| `last_seen_at` | TEXT | NOT NULL | Timestamp of last authenticated activity (throttled DB writes at `>= 60s` intervals to prevent SQLite write contention). |
| `expires_at` | TEXT | NOT NULL | Hard absolute session expiry timestamp (8 hours after `created_at`). |
| `revoked_at` | TEXT | NULL | Timestamp of explicit logout, login replacement, or admin-triggered bulk revocation. |

*Indexes:*
- `idx_sessions_token_hash` ON (`token_hash`)
- `idx_sessions_user_active` ON (`user_id`, `revoked_at`, `expires_at`)

---

### 2.4 `complaint_categories`
Classification types for student grievances and service requests. Categories are soft-deactivated via `is_active = 0`.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Canonical UUIDv4 category identifier. |
| `name` | TEXT | NOT NULL, UNIQUE | Category name (e.g., `Facilities`, `IT Support`, `Academics`). |
| `is_active` | INTEGER | NOT NULL DEFAULT 1, CHECK (`is_active IN (0, 1)`) | Active status flag. |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_categories_active` ON (`is_active`)

---

### 2.5 `complaints`
Central grievance records submitted by students and triaged by staff.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | Canonical UUIDv4 complaint identifier. |
| `ticket_ref` | TEXT | NOT NULL, UNIQUE | Human-readable sequential ticket reference (e.g., `CD-2026-0042`), generated atomically inside a `BEGIN IMMEDIATE` transaction. |
| `created_by` | TEXT | NOT NULL, FK(`users.id` ON DELETE RESTRICT) | Student account that created the ticket. |
| `department_id` | TEXT | NOT NULL, FK(`departments.id` ON DELETE RESTRICT) | Target department responsible for resolution. |
| `category_id` | TEXT | NOT NULL, FK(`complaint_categories.id` ON DELETE RESTRICT) | Category UUIDv4 reference. |
| `assigned_to` | TEXT | NULL, FK(`users.id` ON DELETE RESTRICT) | Active faculty member assigned to work the ticket. |
| `subject` | TEXT | NOT NULL | Brief summary (10–150 characters). |
| `description` | TEXT | NOT NULL | Detailed description (20–4000 characters). |
| `priority` | TEXT | NOT NULL DEFAULT 'standard', CHECK (`priority IN ('low', 'standard', 'high', 'urgent')`) | Triage priority level. |
| `status` | TEXT | NOT NULL DEFAULT 'submitted', CHECK (`status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')`) | Current lifecycle status. |
| `resolved_at` | TEXT | NULL | ISO 8601 UTC timestamp set when transitioning to `resolved`; used to enforce the 7-day `resolved -> reopened` window. |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |
| `updated_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_complaints_owner` ON (`created_by`, `status`)
- `idx_complaints_dept` ON (`department_id`, `status`)
- `idx_complaints_assignee` ON (`assigned_to`, `status`)
- `idx_complaints_ticket` ON (`ticket_ref`)

---

### 2.6 `complaint_comments`
Discussion and response thread attached to a complaint.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | UUIDv4 comment identifier. |
| `complaint_id` | TEXT | NOT NULL, FK(`complaints.id` ON DELETE CASCADE) | Target complaint. |
| `author_id` | TEXT | NOT NULL, FK(`users.id` ON DELETE RESTRICT) | User who wrote the comment. |
| `body` | TEXT | NOT NULL | Comment text (1–2000 characters). |
| `visibility` | TEXT | NOT NULL DEFAULT 'student_visible', CHECK (`visibility IN ('student_visible', 'internal_staff')`) | Visibility boundary (`internal_staff` is excluded at SQL query level for `student` and `admin` support views). |
| `created_at` | TEXT | NOT NULL | ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_comments_complaint` ON (`complaint_id`, `created_at`)

---

### 2.7 `complaint_status_history`
Immutable, append-only log of complaint lifecycle transitions.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | UUIDv4 history record identifier. |
| `complaint_id` | TEXT | NOT NULL, FK(`complaints.id` ON DELETE CASCADE) | Target complaint. |
| `changed_by` | TEXT | NOT NULL, FK(`users.id` ON DELETE RESTRICT) | User who triggered the transition. |
| `old_status` | TEXT | NULL, CHECK (`old_status IS NULL OR old_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')`) | Previous status (`NULL` on initial submission). |
| `new_status` | TEXT | NOT NULL, CHECK (`new_status IN ('submitted', 'triaged', 'assigned', 'in_progress', 'resolved', 'closed', 'reopened')`) | New status value. |
| `reason` | TEXT | NULL | Student-safe transition rationale (e.g., resolution summary, reopen justification, or closure reason). Internal staff triage notes must use `complaint_comments` (`internal_staff`). |
| `created_at` | TEXT | NOT NULL | Transition ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_status_history_complaint` ON (`complaint_id`, `created_at`)

*Immutability Triggers:*
```sql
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
```

---

### 2.8 `notifications`
In-app notification notices generated for state-changing events and `student_visible` / staff-counterpart comment activity.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | UUIDv4 notification identifier. |
| `user_id` | TEXT | NOT NULL, FK(`users.id` ON DELETE CASCADE) | Recipient user. |
| `type` | TEXT | NOT NULL | Event type (e.g., `ticket_submitted`, `ticket_assigned`, `status_changed`, `comment_added`). |
| `resource_id` | TEXT | NOT NULL, FK(`complaints.id` ON DELETE CASCADE) | Target complaint UUIDv4. |
| `message` | TEXT | NOT NULL | Human-readable notification summary (never includes `internal_staff` note content). |
| `read_at` | TEXT | NULL | Timestamp when marked as read by recipient. |
| `created_at` | TEXT | NOT NULL | Generation ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_notifications_user_read` ON (`user_id`, `read_at`, `created_at`)

---

### 2.9 `audit_events`
Immutable, append-only security and accountability event journal. Normal application users have zero write, update, or delete privileges.

| Column | Type | Constraints | Description |
| :--- | :--- | :--- | :--- |
| `id` | TEXT | PRIMARY KEY | UUIDv4 event identifier. |
| `actor_user_id` | TEXT | NULL, FK(`users.id` ON DELETE RESTRICT) | Acting user UUIDv4 (`NULL` for unauthenticated failures or unknown emails). |
| `action` | TEXT | NOT NULL | Action keyword (e.g., `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `COMPLAINT_ASSIGNED`, `ADMIN_SUPPORT_COMPLAINT_VIEWED`). |
| `target_type` | TEXT | NOT NULL | Target entity type (`user`, `complaint`, `session`, `department`, `category`, `system`). |
| `target_id` | TEXT | NULL | Target entity UUIDv4 (when applicable). |
| `request_id` | TEXT | NOT NULL | Correlating UUIDv4 request ID (`X-Request-Id`). |
| `outcome` | TEXT | NOT NULL, CHECK (`outcome IN ('SUCCESS', 'DENIED', 'FAILURE')`) | Outcome classification. |
| `metadata_minimized` | TEXT | NULL | JSON string with minimized metadata (e.g., `{ "ticketRef": "CD-2026-0042", "reason": "..." }`). **Never contains passwords, hashes, raw tokens, raw unknown login emails, or full complaint narrative bodies.** |
| `created_at` | TEXT | NOT NULL | Event ISO 8601 UTC timestamp. |

*Indexes:*
- `idx_audit_created` ON (`created_at`)
- `idx_audit_actor` ON (`actor_user_id`, `created_at`)
- `idx_audit_action` ON (`action`, `created_at`)
- `idx_audit_outcome` ON (`outcome`, `created_at`)
- `idx_audit_target` ON (`target_type`, `target_id`, `created_at`)

*Immutability Triggers:*
```sql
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
```

---

## 3. Data Integrity, Transactions & Unified State Machine

```mermaid
stateDiagram-v2
    [*] --> submitted : Student submits complaint (POST /api/complaints)
    submitted --> triaged : HOD triages (PATCH /status)
    submitted --> assigned : HOD assigns Faculty (POST /assign)
    submitted --> closed : HOD closes with reason (PATCH /status)
    triaged --> assigned : HOD assigns Faculty (POST /assign)
    triaged --> closed : HOD closes with reason (PATCH /status)
    assigned --> in_progress : Assigned Faculty or HOD starts work (PATCH /status)
    in_progress --> resolved : Assigned Faculty or HOD resolves with rationale (PATCH /status)
    resolved --> closed : Owner Student or HOD closes (PATCH /status)
    resolved --> reopened : Owner Student reopens <= 7 days with reason (PATCH /status)
    reopened --> assigned : HOD reassigns Faculty (POST /assign)
    reopened --> in_progress : Assigned Faculty or HOD resumes work (PATCH /status)
    closed --> [*]
```

1. **Authoritative State Machine Transitions (1-for-1 across API & Permissions):**
   - **Initial creation (`POST /api/complaints`):** Inserts `complaints` (`status = 'submitted'`) and `complaint_status_history` (`old_status = NULL, new_status = 'submitted'`) + `audit_events` (`COMPLAINT_CREATED`) inside one `BEGIN IMMEDIATE` transaction.
   - `submitted -> triaged`: HOD (own department) via `PATCH /api/complaints/:id/status`.
   - `submitted -> closed` / `triaged -> closed`: HOD (own department) via `PATCH /api/complaints/:id/status` with mandatory `reason` (e.g., duplicate/invalid submission).
   - `submitted -> assigned` / `triaged -> assigned` / `reopened -> assigned`: **Executed atomically ONLY via `POST /api/complaints/:id/assign` (HOD, own department).** `PATCH /api/complaints/:id/status` strictly rejects `{ "status": "assigned" }` (`400 VALIDATION_ERROR`) to prevent `assigned_to = NULL` split-brain state.
   - `assigned -> in_progress`: Assigned Faculty or HOD (own department) via `PATCH /api/complaints/:id/status`.
   - `reopened -> in_progress`: Assigned Faculty (if `assigned_to IS NOT NULL` and assigned to caller) or HOD (own department, if `assigned_to IS NOT NULL`) via `PATCH /api/complaints/:id/status`.
   - `in_progress -> resolved`: Assigned Faculty or HOD (own department) via `PATCH /api/complaints/:id/status`. Requires either a non-empty `reason` in the request or at least one prior `student_visible` resolution comment on the complaint; atomically sets `complaints.resolved_at = CURRENT_TIMESTAMP`.
   - `resolved -> closed`: Owner Student or HOD (own department) via `PATCH /api/complaints/:id/status`. (`admin` cannot close complaints; no unimplemented background auto-close cron exists in v1.)
   - `resolved -> reopened`: Owner Student via `PATCH /api/complaints/:id/status` **only within 7 days of `complaints.resolved_at`** (`now - resolved_at <= 7 days`) with mandatory `reason`.
   - Any other transition returns `400 Bad Request` (`INVALID_STATE_TRANSITION`).
2. **Assignment & Reassignment Invariants:**
   - An assignee must satisfy `users.role = 'faculty'`, `users.is_active = 1`, and `users.department_id = complaints.department_id`. HOD self-assignment and `facultyId: null` unassignment are rejected (`400`). Assigning `resolved` or `closed` complaints is rejected (`400`).
   - Reassigning an already `assigned` or `in_progress` complaint via `POST /api/complaints/:id/assign` updates `assigned_to` to the new active same-department faculty member, preserves `in_progress` if already `in_progress` (otherwise stays `assigned`), logs `COMPLAINT_REASSIGNED` in `audit_events`, and notifies the new assignee.
   - In `PATCH /api/admin/users/:id`, changing a faculty user's `role` or `department_id` while they have active `assigned` or `in_progress` complaints is rejected with `409 Conflict` (`FACULTY_HAS_ACTIVE_ASSIGNMENTS`); suspending (`is_active = 0`) revokes their sessions atomically and notifies the department HOD if open assigned tickets exist.
3. **`BEGIN IMMEDIATE` Transaction Boundaries & `ticket_ref` Concurrency:**
   - All multi-table mutations (`POST /api/complaints`, `PATCH /api/complaints/:id`, `PATCH /api/complaints/:id/status`, `POST /api/complaints/:id/assign`, `POST /api/complaints/:id/comments`, `PATCH /api/admin/users/:id` + bulk session revocation, and `GET /api/admin/support/complaints*` fail-closed audit logging) execute inside SQLite `BEGIN IMMEDIATE` transactions (`db.transaction(...).immediate(...)` in `better-sqlite3`).
   - `complaints.ticket_ref` (`CD-<YYYY>-<NNNN>`) is generated inside the `BEGIN IMMEDIATE` write lock of `POST /api/complaints` by querying `COALESCE(MAX(CAST(SUBSTR(ticket_ref, 9) AS INTEGER)), 0) + 1` for the current UTC year, eliminating `UNIQUE` constraint race conditions under concurrent submissions.
