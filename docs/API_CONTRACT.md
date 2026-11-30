# CampusDesk — RESTful API Contract Specification

**Document Version:** 1.1  
**Base URLs:**
- Vite Dev Proxy: `http://127.0.0.1:5173/api` -> `http://127.0.0.1:4000/api`
- Single-Origin HTTP: `http://127.0.0.1:4000/api`
- TLS Demonstration Profile: `https://127.0.0.1:4443/api`  
**Content-Type:** `application/json` (All mutation requests; maximum request body `100 KB`, returning `413 PAYLOAD_TOO_LARGE` if exceeded)  
**Authentication:** Cookie-based (`campusdesk_session`), `HttpOnly`, `SameSite=Strict`, `Path=/` (+ `Secure` on `:4443`)  
**CSRF Protection:** Synchronizer token (`X-CSRF-Token`) required on all authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) plus exact `ALLOWED_ORIGINS` (`Origin` / `Referer`) validation. (`POST /api/auth/login` is explicitly documented as exempt from `X-CSRF-Token` with compensating controls.)  
**Canonical Identifiers:** All resource IDs (`id`, `departmentId`, `categoryId`, `facultyId`, `user.departmentId`, `notification.id`) are strict RFC 4122 UUIDv4 strings (`z.string().uuid()`). Path `:id` parameters are validated prior to database queries and return `400 INVALID_UUID` if malformed.  
**Standard Envelope:** Every success and error response includes `"meta": { "requestId": "<uuidv4>", "timestamp": "<iso8601>" }`.

---

## 0. Canonical Error Code Registry & System Health

| HTTP Status | Canonical `error.code` | When Returned |
| :--- | :--- | :--- |
| `400` | `VALIDATION_ERROR` | Zod `.strict()` schema failure (unknown properties, out-of-range length, invalid enum, malformed JSON). |
| `400` | `INVALID_UUID` | Path or query UUID parameter fails `z.string().uuid()`. |
| `400` | `INVALID_STATE_TRANSITION` | Illegal state jump, expired 7-day reopen window, missing resolution rationale, comment on `closed` complaint, `status: "assigned"` on `/status`, or invalid/inactive/non-faculty assignee on `/assign`. |
| `401` | `UNAUTHENTICATED` | Missing, expired (`>30m` idle or `>8h` absolute), revoked, or suspended-user session cookie. |
| `401` | `INVALID_CREDENTIALS` | Wrong password, unknown email, or suspended account on login (identical message & dummy `scrypt` execution). |
| `403` | `CSRF_VALIDATION_FAILED` | Missing/invalid `X-CSRF-Token` or disallowed/malformed `Origin`/`Referer`. |
| `403` | `FORBIDDEN` | Tier-1 RBAC failure (role lacks capability, e.g., Student posting `internal_staff`, non-Admin calling `/admin/*`, non-HOD calling `/assign`). |
| `403` | `SUPPORT_ACCESS_REQUIRED` | Administrator calling routine complaint routes (`/api/complaints*`), or calling `/api/admin/support/complaints*` without `support_access_enabled = 1`. |
| `404` | `NOT_FOUND` | Tier-2 ABAC/BOLA scoping miss (complaint, faculty, or notification outside caller's ownership/department scope, or non-existent UUID). |
| `409` | `CONFLICT` | Duplicate unique key (email, department code/name, category name), Admin self-suspension/self-demotion, or changing role/dept of faculty with active assignments. |
| `413` | `PAYLOAD_TOO_LARGE` | Request JSON body exceeds `100 KB`. |
| `415` | `UNSUPPORTED_MEDIA_TYPE` | Mutation request missing `application/json` `Content-Type`. |
| `429` | `RATE_LIMITED` | Composite `(ip, normalized_email)` or per-IP login rate limit exceeded; includes `Retry-After` header. |
| `500` | `INTERNAL_ERROR` | Unhandled server error or fail-closed transactional audit failure (zero stack/SQL details disclosed). |

### 0.1 `GET /api/health`
Public liveness probe.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": { "status": "ok", "mode": "secure" },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:30:00.000Z" }
}
```

---

## 1. Authentication & Session Endpoints

> **Out of Scope for v1:** Self-service password change (`POST /api/auth/change-password`) is out of scope; password resets are performed by an Administrator via `PATCH /api/admin/users/:id`.

### 1.1 `POST /api/auth/login`
Public endpoint for user authentication.
- **CSRF Exemption & Compensating Controls:** Exempt from `X-CSRF-Token` because no authenticated session exists prior to login. Protected by: (1) exact `ALLOWED_ORIGINS` verification when `Origin`/`Referer` is present, (2) strict `Content-Type: application/json` enforcement, and (3) strict CORS denial (no wildcard cross-origin credentials).
- **Session Replacement:** If the caller sends an existing `campusdesk_session` cookie, the server revokes that prior session before issuing the new session.
- **Response Cache Header:** `Cache-Control: no-store`.

*Request Body (`z.strictObject`):*
```json
{
  "email": "student@campus.edu",
  "password": "CorrectHorseBatteryStaple123!"
}
```
*Validation Rules (Zod `.strict()`):*
- `email`: string, valid email, trimmed, lowercase normalized, max 255 chars.
- `password`: string, min 8 chars, max 128 chars.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "c1f7b0e1-7c9b-4b2a-8801-b54f67c34d10",
      "email": "student@campus.edu",
      "displayName": "Alex Rivera",
      "role": "student",
      "departmentId": "a1b2c3d4-1111-4111-8111-000000000001",
      "department": {
        "id": "a1b2c3d4-1111-4111-8111-000000000001",
        "code": "CSE",
        "name": "Computer Science & Engineering"
      }
    },
    "csrfToken": "a3f89e4c81b2f90d11c4..."
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:30:00.000Z" }
}
```
*Headers Set:* `Set-Cookie: campusdesk_session=<token>; HttpOnly; SameSite=Strict; Path=/` *(+ `; Secure` on `:4443`)*.

*Failure Responses:*
- `400 VALIDATION_ERROR`: Malformed body, invalid email format, or unknown property.
- `401 INVALID_CREDENTIALS` (identical across wrong password, unknown email, and `is_active = 0` suspended account; executes async `scrypt` + `timingSafeEqual` on all paths):
  ```json
  {
    "success": false,
    "error": {
      "code": "INVALID_CREDENTIALS",
      "message": "Invalid email or password."
    },
    "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:30:00.000Z" }
  }
  ```
- `403 CSRF_VALIDATION_FAILED`: Disallowed or malformed `Origin` / `Referer`.
- `429 RATE_LIMITED`: Composite `(ip, normalized_email)` (5 failures / 60s) or per-IP (20 attempts / 60s) limit exceeded; sets `Retry-After` header identically for existing and non-existent emails.

---

### 1.2 `POST /api/auth/logout`
Revokes the active server-side session (`revoked_at = CURRENT_TIMESTAMP`) and clears the session cookie. Requires active session + `X-CSRF-Token`.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": { "message": "Successfully logged out." },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:00.000Z" }
}
```
*Headers Set:* `Set-Cookie: campusdesk_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/` *(+ `; Secure` on `:4443`)*.  
*Failure Responses:* `401 UNAUTHENTICATED`, `403 CSRF_VALIDATION_FAILED`.

---

### 1.3 `GET /api/auth/session`
Checks current session validity (`revoked_at IS NULL`, `users.is_active = 1`, idle `<= 30m`, absolute `<= 8h`) and returns safe user context + active CSRF token. Sets `Cache-Control: no-store`.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "user": {
      "id": "c1f7b0e1-7c9b-4b2a-8801-b54f67c34d10",
      "email": "student@campus.edu",
      "displayName": "Alex Rivera",
      "role": "student",
      "departmentId": "a1b2c3d4-1111-4111-8111-000000000001",
      "supportAccessEnabled": false
    },
    "csrfToken": "a3f89e4c81b2f90d11c4..."
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:30.000Z" }
}
```
*Failure Response:* `401 UNAUTHENTICATED`.

---

### 1.4 `GET /api/auth/csrf`
Returns the active session's deterministic synchronizer CSRF token (`HMAC-SHA256(session.csrf_secret, session.id)`), remaining stable across concurrent SPA tabs until login or session rotation. Sets `Cache-Control: no-store`.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": { "csrfToken": "a3f89e4c81b2f90d11c4..." },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:35.000Z" }
}
```
*Failure Response:* `401 UNAUTHENTICATED`.

---

### 1.5 `GET /api/me`
Returns the authenticated caller's own profile with hydrated department metadata.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "id": "c1f7b0e1-7c9b-4b2a-8801-b54f67c34d10",
    "email": "student@campus.edu",
    "displayName": "Alex Rivera",
    "role": "student",
    "department": {
      "id": "a1b2c3d4-1111-4111-8111-000000000001",
      "code": "CSE",
      "name": "Computer Science & Engineering"
    },
    "supportAccessEnabled": false
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:40.000Z" }
}
```
*Failure Response:* `401 UNAUTHENTICATED`.

---

## 2. Reference Directories

### 2.1 `GET /api/departments`
Returns active departments (`is_active = 1`) for complaint creation and UI display. *Access:* Any authenticated user.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "items": [
      { "id": "a1b2c3d4-1111-4111-8111-000000000001", "code": "CSE", "name": "Computer Science & Engineering" }
    ]
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:45.000Z" }
}
```

### 2.2 `GET /api/categories`
Returns active complaint categories (`is_active = 1`). *Access:* Any authenticated user.

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "items": [
      { "id": "b1b2c3d4-2222-4222-8222-000000000002", "name": "IT Support" }
    ]
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:31:50.000Z" }
}
```

---

## 3. Complaint Management Endpoints

### 3.1 `POST /api/complaints`
Allows authenticated students to submit a new grievance. Executes inside a `BEGIN IMMEDIATE` transaction generating atomic `ticket_ref`, inserting `complaints`, initial `complaint_status_history` (`old_status: null, new_status: 'submitted'`), and `audit_events` (`COMPLAINT_CREATED`).

*Allowed Role:* `student` (`403 FORBIDDEN` for other roles)  
*Headers:* `X-CSRF-Token`  
*Request Body (`z.strictObject`):*
```json
{
  "departmentId": "a1b2c3d4-1111-4111-8111-000000000001",
  "categoryId": "b1b2c3d4-2222-4222-8222-000000000002",
  "subject": "Lab 3 workstation network port disconnected",
  "description": "Ethernet wall jack B-12 in CSE Lab 3 has physical damage and does not negotiate link.",
  "priority": "standard"
}
```
*Validation Rules (Zod `.strict()`):*
- `departmentId`: `z.string().uuid()` referencing an active (`is_active = 1`) department.
- `categoryId`: `z.string().uuid()` referencing an active (`is_active = 1`) category.
- `subject`: string, trimmed, min 10 chars, max 150 chars.
- `description`: string, trimmed, min 20 chars, max 4000 chars.
- `priority`: enum (`low`, `standard`, `high`, `urgent`). Default: `standard`.
- Unknown fields (`createdBy`, `status`, `assignedTo`, `ticketRef`, etc.) are rejected with `400 VALIDATION_ERROR`.

*Success Response (201 Created):*
```json
{
  "success": true,
  "data": {
    "id": "e2a3b4c5-4444-4444-8444-000000000004",
    "ticketRef": "CD-2026-0042",
    "status": "submitted",
    "priority": "standard",
    "createdAt": "2026-11-30T10:35:00.000Z"
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T10:35:00.000Z" }
}
```
*Failure Responses:* `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 FORBIDDEN` / `CSRF_VALIDATION_FAILED`, `413 PAYLOAD_TOO_LARGE`.

---

### 3.2 `GET /api/complaints`
Retrieves paginated complaints queue scoped strictly to the caller's role in SQL.

*Access & Scoping:*
- `student`: `WHERE c.created_by = req.user.id`
- `faculty`: `WHERE c.assigned_to = req.user.id AND c.department_id = req.user.departmentId`
- `hod`: `WHERE c.department_id = req.user.departmentId`
- `admin`: Denied with **`403 FORBIDDEN` (`SUPPORT_ACCESS_REQUIRED`)**. Admins must use `/api/admin/support/complaints`.

*Query Parameters (Zod `.strict()`):*
- `q`: optional trimmed string, max 100 chars. Parameterized search across `subject` and `ticket_ref` using `LIKE ? ESCAPE '\'` (escaping `%`, `_`, `\`).
- `status`: optional enum (`submitted`, `triaged`, `assigned`, `in_progress`, `resolved`, `closed`, `reopened`).
- `priority`: optional enum (`low`, `standard`, `high`, `urgent`).
- `categoryId`: optional `z.string().uuid()`.
- `sortBy`: optional allowlist (`createdAt`, `updatedAt`, `priority`, `status`). Default `createdAt`.
- `sortOrder`: optional enum (`asc`, `desc`). Default `desc`.
- `page`: integer `>= 1` (default `1`).
- `limit`: integer `1..50` (default `20`).

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "items": [
      {
        "id": "e2a3b4c5-4444-4444-8444-000000000004",
        "ticketRef": "CD-2026-0042",
        "subject": "Lab 3 workstation network port disconnected",
        "status": "submitted",
        "priority": "standard",
        "department": { "id": "a1b2c3d4-1111-4111-8111-000000000001", "code": "CSE", "name": "Computer Science & Engineering" },
        "category": { "id": "b1b2c3d4-2222-4222-8222-000000000002", "name": "IT Support" },
        "assignedTo": null,
        "createdAt": "2026-11-30T10:35:00.000Z",
        "updatedAt": "2026-11-30T10:35:00.000Z"
      }
    ]
  },
  "meta": {
    "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa",
    "timestamp": "2026-11-30T10:36:00.000Z",
    "pagination": { "page": 1, "limit": 20, "total": 1, "totalPages": 1 }
  }
}
```
*Failure Responses:* `400 VALIDATION_ERROR`, `401 UNAUTHENTICATED`, `403 SUPPORT_ACCESS_REQUIRED` (Admin).

---

### 3.3 `GET /api/complaints/:id`
Retrieves detailed complaint record, status history, and comments.

*Access Control:*
- Path `:id` validated with `z.string().uuid()` -> `400 INVALID_UUID` if invalid.
- `admin`: Denied with **`403 FORBIDDEN` (`SUPPORT_ACCESS_REQUIRED`)**.
- `student`: `WHERE id = ? AND created_by = ?`. Repository SQL **strictly filters comments** with `AND visibility = 'student_visible'` (never fetches or returns `internal_staff` notes).
- `faculty`: `WHERE id = ? AND assigned_to = ? AND department_id = ?` (returns both `student_visible` and `internal_staff`).
- `hod`: `WHERE id = ? AND department_id = ?` (returns both `student_visible` and `internal_staff`).
- Out-of-scope or non-existent UUID returns **`404 NOT_FOUND`** (never `403`).

*Success Response (200 OK):*
```json
{
  "success": true,
  "data": {
    "id": "e2a3b4c5-4444-4444-8444-000000000004",
    "ticketRef": "CD-2026-0042",
    "subject": "Lab 3 workstation network port disconnected",
    "description": "Ethernet wall jack B-12 in CSE Lab 3 has physical damage and does not negotiate link.",
    "priority": "standard",
    "status": "assigned",
    "resolvedAt": null,
    "department": { "id": "a1b2c3d4-1111-4111-8111-000000000001", "code": "CSE", "name": "Computer Science & Engineering" },
    "category": { "id": "b1b2c3d4-2222-4222-8222-000000000002", "name": "IT Support" },
    "createdBy": { "id": "c1f7b0e1-7c9b-4b2a-8801-b54f67c34d10", "displayName": "Alex Rivera" },
    "assignedTo": { "id": "d1d2d3d4-3333-4333-8333-000000000003", "displayName": "Dr. Priya Nair" },
    "comments": [
      {
        "id": "f3a4b5c6-5555-4555-8555-000000000005",
        "author": { "id": "d1d2d3d4-3333-4333-8333-000000000003", "displayName": "Dr. Priya Nair", "role": "faculty" },
        "body": "Inspecting port B-12 this afternoon.",
        "visibility": "student_visible",
        "createdAt": "2026-11-30T11:00:00.000Z"
      }
    ],
    "statusHistory": [
      {
        "id": "11111111-1111-4111-8111-111111111111",
        "oldStatus": null,
        "newStatus": "submitted",
        "reason": null,
        "changedBy": { "id": "c1f7b0e1-7c9b-4b2a-8801-b54f67c34d10", "displayName": "Alex Rivera" },
        "createdAt": "2026-11-30T10:35:00.000Z"
      }
    ],
    "createdAt": "2026-11-30T10:35:00.000Z",
    "updatedAt": "2026-11-30T10:40:00.000Z"
  },
  "meta": { "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa", "timestamp": "2026-11-30T11:05:00.000Z" }
}
```

---

### 3.4 `POST /api/complaints/:id/comments`
Adds a comment to a complaint inside a `BEGIN IMMEDIATE` transaction (comment insert + notification + `COMPLAINT_COMMENT_ADDED` audit event).

*Allowed Roles:* Owner Student, Assigned Faculty, Department HOD (`admin` denied `403`).  
*Headers:* `X-CSRF-Token`  
*Request Body (`z.strictObject`):*
```json
{
  "body": "The network switch port was reset and connectivity is restored. Please verify.",
  "visibility": "student_visible"
}
```
*Validation & Authorization Rules:*
- `body`: string, trimmed, min 1 char, max 2000 chars.
- `visibility`: enum (`student_visible`, `internal_staff`), defaults to `'student_visible'`.
- If `req.user.role === 'student'` and `visibility === 'internal_staff'`, return **`403 FORBIDDEN`**.
- If complaint is out-of-scope, return **`404 NOT_FOUND`**.
- If complaint `status === 'closed'`, return **`400 INVALID_STATE_TRANSITION`**.
- **Notification Rules:** `internal_staff` comments **never** create a notification for the Student (notify counterpart department HOD or assigned Faculty only). `student_visible` comments notify the owning Student (when authored by staff) or assigned Faculty / HOD (when authored by Student).

*Success Response (201 Created):* Returns created comment DTO + `meta`.

---

### 3.5 `PATCH /api/complaints/:id`
Allows HOD to update triage metadata (`priority` and/or `categoryId`) for complaints in their department.

*Allowed Role:* `hod` (`403 FORBIDDEN` for other roles)  
*Headers:* `X-CSRF-Token`  
*Request Body (`z.strictObject`, at least one field required):*
```json
{
  "priority": "high",
  "categoryId": "b1b2c3d4-2222-4222-8222-000000000002"
}
```
*Rules:* Cross-department `:id` returns `404 NOT_FOUND`; `closed` complaints return `400 INVALID_STATE_TRANSITION`; writes `COMPLAINT_METADATA_UPDATED` audit event inside `BEGIN IMMEDIATE`.

---

### 3.6 `PATCH /api/complaints/:id/status`
Transitions complaint status according to the unified state machine.

*Allowed Roles & Check Order:*
1. **Zod `.strict()` Validation (`400`):** `status` enum (`triaged`, `in_progress`, `resolved`, `closed`, `reopened` — **`'assigned'` is rejected with `400 INVALID_STATE_TRANSITION`**; clients must use `POST /api/complaints/:id/assign`), optional `reason` (trimmed string, max 500 chars).
2. **Tier-1 RBAC (`403 FORBIDDEN`):**
   - `student`: allowed requested target statuses are ONLY `closed` and `reopened`. Any other target status (e.g., `triaged`, `in_progress`, `resolved`) returns `403 FORBIDDEN` before DB lookup.
   - `faculty`: allowed target statuses are `in_progress`, `resolved`.
   - `hod`: allowed target statuses are `triaged`, `in_progress`, `resolved`, `closed`.
   - `admin`: `403 FORBIDDEN`.
3. **Tier-2 Scoped Lookup (`404 NOT_FOUND`):** Enforces ownership (`created_by = ?`), assignment (`assigned_to = ? AND department_id = ?`), or department (`department_id = ?`).
4. **Tier-3 State Machine (`400 INVALID_STATE_TRANSITION`):**
   - Validates `old_status -> new_status` against `PERMISSION_MATRIX.md §4`.
   - `in_progress -> resolved`: requires non-empty `reason` OR prior `student_visible` comment; sets `resolved_at = CURRENT_TIMESTAMP`.
   - `resolved -> reopened`: requires mandatory `reason` AND `(now - resolved_at) <= 7 days`.
   - `submitted/triaged -> closed` (HOD): requires mandatory `reason`.

*Headers:* `X-CSRF-Token`  
*Request Body:*
```json
{
  "status": "resolved",
  "reason": "Hardware replacement completed and link verified."
}
```
*Success Response (200 OK):* Returns updated `{ id, ticketRef, status, resolvedAt, updatedAt }` + `meta`.

---

### 3.7 `POST /api/complaints/:id/assign`
Atomically assigns or reassigns a complaint to an active faculty member in the same department inside a `BEGIN IMMEDIATE` transaction.

*Allowed Role & Check Order:*
1. **Tier-1 RBAC (`403 FORBIDDEN`):** Only `hod` permitted.
2. **Zod `.strict()` (`400`):** `{ "facultyId": "<uuidv4>" }` (`z.string().uuid()`).
3. **Tier-2 Scoped Lookup (`404 NOT_FOUND`):**
   - Complaint must exist with `department_id = req.user.departmentId`.
   - Target user (`facultyId`) must exist with `department_id = req.user.departmentId`. (Cross-department complaint OR cross-department faculty returns `404 NOT_FOUND`.)
4. **Tier-3 Business Validation (`400 INVALID_STATE_TRANSITION`):**
   - Target user must have `role = 'faculty'` and `is_active = 1` (HOD self-assign, non-faculty, or suspended user returns `400`).
   - Complaint must not be `resolved` or `closed` (`400`).
   - Transitions `submitted`, `triaged`, or `reopened` -> `assigned` (writing `complaint_status_history`); preserves `in_progress` if reassigning an `in_progress` complaint; writes `COMPLAINT_ASSIGNED` / `COMPLAINT_REASSIGNED` audit event and notifies assignee.

*Headers:* `X-CSRF-Token`  
*Request Body:*
```json
{
  "facultyId": "d1d2d3d4-3333-4333-8333-000000000003"
}
```
*Success Response (200 OK):* Returns `{ id, ticketRef, status, assignedTo }` + `meta`.

---

## 4. HOD & Administrative Endpoints

### 4.1 `GET /api/hod/metrics`
Returns grievance operational aggregates strictly scoped to `req.user.departmentId` (counts by status, priority, open backlog, average resolution hours).  
*Allowed Role:* `hod` only (`403 FORBIDDEN` for all other roles, including `admin`).

### 4.2 `GET /api/hod/faculty`
Returns active `faculty` users (`id, displayName, email`) in `req.user.departmentId` for assignment dropdowns.  
*Allowed Role:* `hod` only (`403 FORBIDDEN` otherwise).

### 4.3 `GET /api/admin/metrics`
Returns system-wide aggregate operational counts (total users by role, departments, complaints by status/department — **zero** complaint subjects, descriptions, or comments).  
*Allowed Role:* `admin` only (`403 FORBIDDEN` otherwise).

### 4.4 `GET /api/admin/users` & `POST /api/admin/users`
List and provision user accounts. *Allowed Role:* `admin` only (`403 FORBIDDEN` otherwise).
- `POST /api/admin/users` (`X-CSRF-Token`, `z.strictObject`):
  - `email`: valid lowercase normalized email (`409 CONFLICT` if duplicate).
  - `displayName`: trimmed string, 2–100 chars.
  - `password`: string, min 12 chars, max 128 chars (must include upper, lower, digit, symbol).
  - `role`: enum (`student`, `faculty`, `hod`, `admin`).
  - `departmentId`: `z.string().uuid()` (required for `student`/`faculty`/`hod`; must be `null` for `admin`).
  - `supportAccessEnabled`: optional boolean (default `false`; only `true` permitted when `role === 'admin'`).
- **Response DTO Safety:** Never returns `password_hash`, `failed_login_attempts`, or `lockout_until`.

### 4.5 `PATCH /api/admin/users/:id`
Updates user status (`isActive`), `role`, `departmentId`, `supportAccessEnabled`, `displayName`, or resets `password` inside a `BEGIN IMMEDIATE` transaction. *Allowed Role:* `admin` + `X-CSRF-Token`.
- **Self-Protection (`409 CONFLICT`):** Admin cannot suspend (`isActive: false`) or demote (`role !== 'admin'`) their own account (`id === req.user.id`).
- **Active Assignment Protection (`409 CONFLICT`):** Changing a faculty user's `role` or `departmentId` while they hold active `assigned` or `in_progress` complaints returns `409 CONFLICT` (`FACULTY_HAS_ACTIVE_ASSIGNMENTS`).
- **Atomic Session Revocation:** Modifying `isActive: false`, `role`, `departmentId`, or `password` atomically revokes all active sessions for `:id` (`UPDATE sessions SET revoked_at = CURRENT_TIMESTAMP WHERE user_id = ? AND revoked_at IS NULL`) and writes `USER_SUSPENDED`, `ROLE_MODIFIED`, `USER_PASSWORD_RESET`, or `USER_UPDATED` in `audit_events`.

### 4.6 `GET/POST/PATCH /api/admin/departments` & `/api/admin/categories`
Admin-only CRUD (`isActive` soft deactivation; `POST` `201`, `PATCH /:id` `200`, duplicate code/name `409 CONFLICT`, non-admin `403 FORBIDDEN`). `X-CSRF-Token` required on mutations.

### 4.7 `GET /api/admin/support/complaints` & `GET /api/admin/support/complaints/:id`
Dedicated, audited Administrator support-investigation endpoints.
- **Authorization Gate:** Requires `req.user.role === 'admin' && req.user.supportAccessEnabled === true`. Missing `supportAccessEnabled` logs `ADMIN_SUPPORT_ACCESS_DENIED` and returns **`403 SUPPORT_ACCESS_REQUIRED`**.
- **Mandatory Query Param:** `reason` (trimmed string, 10–250 chars; validated via Zod `.strict()` -> `400 VALIDATION_ERROR` if missing/short).
- **Fail-Closed Audit Transaction (`BEGIN IMMEDIATE`):** Inserts `ADMIN_SUPPORT_COMPLAINT_LISTED` or `ADMIN_SUPPORT_COMPLAINT_VIEWED` into `audit_events` (`target_type: 'complaint'`, `target_id`, `metadata_minimized: { reason, ticketRef }` — never complaint body) before returning records. `internal_staff` notes remain excluded from support-access responses.

### 4.8 `GET /api/admin/audit-events`
Returns paginated security audit events (`meta.pagination`). *Allowed Role:* `admin` (`403 FORBIDDEN` otherwise).
- **Query Params (Zod `.strict()`):** `actorUserId` (UUID), `action` (string), `targetType` (string), `targetId` (UUID), `outcome` (`SUCCESS`, `DENIED`, `FAILURE`), `from` (ISO8601), `to` (ISO8601), `page` (`>= 1`), `limit` (`1..100`).

---

## 5. Notifications Endpoints

### 5.1 `GET /api/notifications`
Returns paginated in-app notifications scoped strictly to `req.user.id` (`page`, `limit`, `unreadOnly` optional boolean).

### 5.2 `PATCH /api/notifications/:id/read`
Marks a single notification as read (`read_at = CURRENT_TIMESTAMP`). Requires `X-CSRF-Token`. Returns `400 INVALID_UUID` on malformed `:id` and `404 NOT_FOUND` if the notification does not belong to `req.user.id`.
