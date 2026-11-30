# CampusDesk — Role-Based & Object-Level Permission Matrix

**Document Version:** 1.1  
**Enforcement Authority:** Express 5 Server-Side Middleware & SQL Query Scoping (Never UI client-side logic)

---

## 1. Principles of Access Control

1. **Deny by Default:** Unless a specific permission is granted to a role for an action and target object, access is categorically denied.
2. **Deterministic Dual-Tier Authorization Order:**
   - **Tier 1: Function-Level Access Control (RBAC):** Evaluated *before* object lookup. Can this user role perform this action or target status at all? (e.g., `student` calling `POST /assign`, `admin` reading routine `/api/complaints`, or `student` requesting `status: "in_progress"` -> **`403 Forbidden`**).
   - **Tier 2: Object-Level Access Control (ABAC / Ownership & Department Scope):** Evaluated inside parameterized SQL `WHERE` clauses (`created_by = ?`, `assigned_to = ? AND department_id = ?`, `department_id = ?`). Any direct ID access outside scope returns **`404 Not Found`** to prevent resource ID enumeration (BOLA/IDOR defense).
   - **Tier 3: Business-State & Schema Validation:** Evaluated after scope resolution (e.g., illegal status transition, expired 7-day reopen window, inactive/non-faculty assignee -> **`400 Bad Request`**).
3. **Department Scoping:** Faculty and HOD accounts are bound to `req.user.departmentId`. They can never access complaints, assignments, or metrics belonging to another department.
4. **Administrator Separation of Duties:** Administrators govern system directories, accounts, and audit logs. Routine access to complaint content (`GET /api/complaints`, `GET /api/complaints/:id`) is denied (`403 SUPPORT_ACCESS_REQUIRED`). Exceptional support reads require `users.support_access_enabled = 1`, dedicated support endpoints, a mandatory justification `reason`, and a fail-closed `audit_events` record.

---

## 2. Granular Permissions Matrix

| Capability / API Operation | Endpoint(s) | Student | Faculty | HOD | Administrator | Required Scoping & Return Code |
| :--- | :--- | :---: | :---: | :---: | :---: | :--- |
| **Health Check** | `GET /api/health` | ✅ (Public) | ✅ (Public) | ✅ (Public) | ✅ (Public) | Public status probe (`status`, `mode` only). |
| **Authenticate (Login/Logout/Session/CSRF)** | `/api/auth/*` | ✅ | ✅ | ✅ | ✅ | Public login (exempt from `X-CSRF-Token`, protected by Origin/JSON/CORS); authenticated logout/session/csrf. |
| **View Self Profile** | `GET /api/me` | ✅ (Own) | ✅ (Own) | ✅ (Own) | ✅ (Own) | Scoped strictly to `req.user.id`. |
| **List Active Departments & Categories** | `GET /api/departments`, `GET /api/categories` | ✅ | ✅ | ✅ | ✅ | Authenticated users; returns active directory items only. |
| **Create Complaint** | `POST /api/complaints` | ✅ | ❌ | ❌ | ❌ | `created_by` derived from session; non-students get `403`. |
| **List / Search Complaints** | `GET /api/complaints` | ✅ (Own) | ✅ (Assigned) | ✅ (Own Dept) | ❌ (`403`) | SQL-scoped `WHERE`; parameterized `q` (`LIKE ... ESCAPE '\'`); Admin gets `403 SUPPORT_ACCESS_REQUIRED`. |
| **View Complaint Details** | `GET /api/complaints/:id` | ✅ (Own) | ✅ (Assigned) | ✅ (Own Dept) | ❌ (`403`) | Returns `404` if out-of-scope; SQL strips `internal_staff` comments for Student; Admin gets `403 SUPPORT_ACCESS_REQUIRED`. |
| **Audited Admin Support Complaint Read** | `GET /api/admin/support/complaints*` | ❌ | ❌ | ❌ | ⚠️ (Audited) | Requires `role = 'admin' AND support_access_enabled = 1` + `reason` (10–250 chars) + fail-closed `audit_events`; `internal_staff` notes remain excluded. |
| **Add Comment (`student_visible`)** | `POST /api/complaints/:id/comments` | ✅ (Own) | ✅ (Assigned) | ✅ (Own Dept) | ❌ | Rejected (`400`) if complaint is `closed`. |
| **Add Internal Staff Note (`internal_staff`)** | `POST /api/complaints/:id/comments` | ❌ (`403`) | ✅ (Assigned) | ✅ (Own Dept) | ❌ | Student attempting `internal_staff` gets `403`; excluded from Student `GET` and Student notifications. |
| **Change Complaint Priority / Category** | `PATCH /api/complaints/:id` | ❌ | ❌ | ✅ (Own Dept) | ❌ | HOD triage only; cross-dept returns `404`; closed returns `400`. |
| **Transition Complaint Status** | `PATCH /api/complaints/:id/status` | ⚠️ (Close/Reopen Own) | ✅ (Assigned) | ✅ (Own Dept) | ❌ | Tier-1 role allowed target status (`403`) -> Tier-2 scoped lookup (`404`) -> state matrix (`400`). Rejects `status: 'assigned'`. |
| **Assign / Reassign Faculty** | `POST /api/complaints/:id/assign` | ❌ | ❌ | ✅ (Own Dept) | ❌ | Tier-1 HOD (`403`) -> Tier-2 same-dept complaint & faculty (`404`) -> active faculty/state (`400`). |
| **List Department Faculty** | `GET /api/hod/faculty` | ❌ | ❌ | ✅ (Own Dept) | ❌ | Returns active `faculty` in `req.user.departmentId`. |
| **View Department Analytics** | `GET /api/hod/metrics` | ❌ | ❌ | ✅ (Own Dept) | ❌ | Strictly scoped to `req.user.departmentId`; non-HOD gets `403`. |
| **View System Analytics** | `GET /api/admin/metrics` | ❌ | ❌ | ❌ | ✅ (System-wide) | Aggregate counts only (zero complaint subjects/descriptions/comments). |
| **Manage Users (List/Create/Update)** | `GET/POST/PATCH /api/admin/users*` | ❌ | ❌ | ❌ | ✅ | Admin only (`403` otherwise); `PATCH` revokes target sessions on suspension/role/dept/password reset; blocks self-demotion/self-suspension (`409`). |
| **Manage Departments & Categories** | `GET/POST/PATCH /api/admin/departments*`, `/categories*` | ❌ | ❌ | ❌ | ✅ | Admin only (`403` otherwise). |
| **View Security Audit Logs** | `GET /api/admin/audit-events` | ❌ | ❌ | ❌ | ✅ | Admin only (`403` otherwise); minimized metadata, zero secrets. |
| **Modify / Delete Audit Logs or Status History** | *(None — prohibited)* | ❌ | ❌ | ❌ | ❌ | Enforced by SQLite `BEFORE UPDATE`/`BEFORE DELETE` triggers (`ABORT`). |
| **List / Mark Own Notifications Read** | `GET /api/notifications`, `PATCH /api/notifications/:id/read` | ✅ (Own) | ✅ (Own) | ✅ (Own) | ✅ (Own) | Scoped to `req.user.id`; foreign `:id` returns `404 Not Found`. |

*Legend:*  
✅ **Allowed** within documented scope  
⚠️ **Conditional / Scoped** (explicit role target-status subset or `support_access_enabled = 1` + mandatory `reason` + audit event)  
❌ **Denied** (`403 Forbidden` for Tier-1 RBAC / `404 Not Found` for Tier-2 BOLA)

---

## 3. Scoping Rules by Role

### 3.1 Student Scoping Rule
```sql
-- Student complaints query
SELECT * FROM complaints
WHERE created_by = :current_user_id
ORDER BY created_at DESC;
```
*Rule:* A student cannot access complaints where `created_by != req.user.id`. Any direct access attempt by ID (`/api/complaints/:id`) where `created_by != req.user.id` returns `HTTP 404 Not Found`. Comments queries for students always include `AND visibility = 'student_visible'`.

### 3.2 Faculty Scoping Rule
```sql
-- Faculty assigned queue
SELECT * FROM complaints
WHERE assigned_to = :current_user_id
  AND department_id = :current_user_department_id
ORDER BY priority DESC, created_at ASC;
```
*Rule:* A faculty member cannot view tickets assigned to other faculty, unassigned tickets, or tickets belonging to other departments. Attempting direct access returns `HTTP 404 Not Found`.

### 3.3 HOD Scoping Rule
```sql
-- HOD department-wide triage queue
SELECT * FROM complaints
WHERE department_id = :current_user_department_id
ORDER BY created_at DESC;
```
*Rule:* An HOD has oversight over all complaints belonging to their own department (`department_id = req.user.departmentId`). Any attempt via direct ID access (`/api/complaints/:id`, `PATCH /api/complaints/:id`, `PATCH /api/complaints/:id/status`, `POST /api/complaints/:id/assign`) to target a complaint or faculty member in a **different** `department_id` unambiguously returns **`HTTP 404 Not Found`** to prevent cross-department resource enumeration.

### 3.4 Administrator Scoping Rule
*Rule:* Administrators govern user accounts, roles, departments, categories, aggregate system metrics (`GET /api/admin/metrics`), and `audit_events`. Routine complaint list/detail routes return **`403 Forbidden` (`SUPPORT_ACCESS_REQUIRED`)** for `admin`. Exceptional support access is granted **only** on `/api/admin/support/complaints*` when `req.user.supportAccessEnabled === true`, a valid `reason` (10–250 chars) is provided, and an `ADMIN_SUPPORT_*` audit event is committed in the same fail-closed transaction.

---

## 4. State Transition Authorization Matrix

| Initial State | Requested New State | Endpoint | Allowed Actor(s) | Prerequisite Conditions |
| :--- | :--- | :--- | :--- | :--- |
| *(new)* | `submitted` | `POST /api/complaints` | Student | Valid `departmentId` & `categoryId`; initializes `complaint_status_history`. |
| `submitted` | `triaged` | `PATCH /api/complaints/:id/status` | HOD | Complaint belongs to HOD's department. |
| `submitted` | `closed` | `PATCH /api/complaints/:id/status` | HOD | Complaint belongs to HOD's department; mandatory `reason`. |
| `triaged` | `closed` | `PATCH /api/complaints/:id/status` | HOD | Complaint belongs to HOD's department; mandatory `reason`. |
| `submitted` | `assigned` | `POST /api/complaints/:id/assign` | HOD | Assignee is active `faculty` in same department; `PATCH /status` rejects `assigned` (`400`). |
| `triaged` | `assigned` | `POST /api/complaints/:id/assign` | HOD | Assignee is active `faculty` in same department; `PATCH /status` rejects `assigned` (`400`). |
| `reopened` | `assigned` | `POST /api/complaints/:id/assign` | HOD | Assignee is active `faculty` in same department; `PATCH /status` rejects `assigned` (`400`). |
| `assigned` | `in_progress` | `PATCH /api/complaints/:id/status` | Assigned Faculty, HOD | Caller is assigned faculty or own-dept HOD. |
| `reopened` | `in_progress` | `PATCH /api/complaints/:id/status` | Assigned Faculty, HOD | `assigned_to IS NOT NULL`; caller is assigned faculty or own-dept HOD. |
| `in_progress` | `resolved` | `PATCH /api/complaints/:id/status` | Assigned Faculty, HOD | Non-empty `reason` OR prior `student_visible` resolution comment; sets `resolved_at`. |
| `resolved` | `closed` | `PATCH /api/complaints/:id/status` | Student (Owner), HOD | Owner student acknowledges or own-dept HOD closes. (`admin` denied `403`). |
| `resolved` | `reopened` | `PATCH /api/complaints/:id/status` | Student (Owner) | Mandatory `reason` AND `now - resolved_at <= 7 days` (`400` if expired). |
| *Any* | *Any invalid jump / `assigned` via `/status`* | `PATCH /api/complaints/:id/status` | *None* | `403` if role cannot perform requested target status; `404` if out-of-scope; `400` if illegal transition (`INVALID_STATE_TRANSITION`). |
