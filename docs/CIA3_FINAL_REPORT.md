# CampusDesk — Secure University Student Services and Grievance Management System

**Course / Assessment:** CIA 3 — Web Application Security  
**Document Type:** Final Consolidated Security Engineering & VAPT Project Report  
**Repository:** `https://github.com/krithick-rk/CampusDesk.git`  
**Date:** November 30, 2026  

---

## Table of Contents

1. [Chapter 1 — Introduction](#chapter-1--introduction)
2. [Chapter 2 — System Analysis and Requirements](#chapter-2--system-analysis-and-requirements)
3. [Chapter 3 — System Architecture and Technology](#chapter-3--system-architecture-and-technology)
4. [Chapter 4 — Secure Application Implementation](#chapter-4--secure-application-implementation)
5. [Chapter 5 — Vulnerability Lab](#chapter-5--vulnerability-lab)
6. [Chapter 6 — Vulnerability Assessment and Penetration Testing](#chapter-6--vulnerability-assessment-and-penetration-testing)
7. [Chapter 7 — Security Remediation](#chapter-7--security-remediation)
8. [Chapter 8 — Independent Security Verification](#chapter-8--independent-security-verification)
9. [Chapter 9 — Testing and Results](#chapter-9--testing-and-results)
10. [Chapter 10 — Limitations and Future Enhancements](#chapter-10--limitations-and-future-enhancements)
11. [Chapter 11 — Conclusion](#chapter-11--conclusion)
12. [References](#references)

---

## Chapter 1 — Introduction

### 1.1 Background and Motivation
Modern universities process hundreds of student service requests and grievances across academic departments, laboratories, facilities, IT support, and administration. When managed through ad-hoc channels—such as email chains, shared spreadsheets, or messaging groups—grievances suffer from delayed resolution, unclear ownership, lack of auditability, and accidental exposure of sensitive student matters.

### 1.2 Problem Statement
A digital grievance management portal solves operational tracking but simultaneously concentrates sensitive academic, disciplinary, and personal records into a multi-role web application. If built without rigorous server-side security engineering, common defects—such as Broken Object-Level Authorization (BOLA), Broken Function-Level Authorization (BFLA), Cross-Site Scripting (XSS), SQL Injection (SQLi), and weak authentication controls—allow unauthorized peers to read confidential grievances, tamper with departmental workflows, or compromise staff sessions.

### 1.3 Why University Grievance Management Requires Security
1. **Confidentiality:** Student grievances frequently contain sensitive personal, academic, or accommodation details that must never be visible to other students, unassigned faculty, or unrelated departments, and internal staff deliberation notes (`internal_staff`) must remain hidden from students.
2. **Integrity & Non-Repudiation:** Workflow transitions (triaging, faculty assignment, status updates) and security events must follow strict role rules and leave an append-only audit trail.
3. **Least Privilege Governance:** Even system administrators managing accounts and directories should not routinely browse private student grievance narratives without an explicit, justified, and audited support-access workflow.

### 1.4 Project Objectives
1. Design and build **CampusDesk**, a full-stack, security-first university student services and grievance management platform.
2. Implement server-authoritative controls covering salted `scrypt` authentication, opaque server-side sessions, HMAC CSRF protection, RBAC/ABAC SQL scoping, strict Zod v4 validation, parameterized SQLite queries, contextual React output encoding, Helmet CSP headers, rate limiting, and append-only audit logging.
3. Implement a strictly isolated, loopback-only **Vulnerability Lab** (`CD-LAB-01` through `CD-LAB-05`) demonstrating five classic web/API vulnerabilities using synthetic data.
4. Conduct controlled **Vulnerability Assessment and Penetration Testing (VAPT)** comparing the vulnerable lab against the secure application with mathematically verified CVSS v3.1 ratings.
5. Verify remediations and defense-in-depth controls through unit, API, security regression, and Playwright browser tests, plus a zero-vulnerability production dependency audit.

### 1.5 Project Scope
- **In Scope:** Full-stack secure web application (`apps/web`, `apps/api`, `packages/shared`, `database/`), opt-in isolated lab (`lab/vulnerable/`), synthetic seed fixtures, automated test suites (`tests/`), and consolidated evidence (`evidence/`, `lab/evidence/`, `lab/reports/`).
- **Out of Scope:** External network deployment, real university student/staff personal data, file-upload attachments, rich-text HTML editors, and third-party OAuth/SSO providers.

### 1.6 Intended Users and Roles
CampusDesk serves four strictly separated institutional roles: **Student**, **Faculty**, **Head of Department (HOD)**, and **Administrator**.

---

## Chapter 2 — System Analysis and Requirements

### 2.1 Functional Requirements
- **Authentication & Session Lifecycle:** Institutional email/password sign-in, session inspection (`/api/me`, `/api/auth/session`), CSRF token retrieval (`/api/auth/csrf`), and server-side session revocation on sign-out.
- **Complaint Submission & Tracking:** Students submit grievances with department, category, priority, subject, and description, receiving a sequential `CD-<YYYY>-<NNNN>` ticket reference.
- **Departmental Triage & Assignment:** HODs triage department tickets (`submitted -> triaged`), update priority/category metadata, and assign/reassign tickets to active faculty within their own department.
- **Resolution & Follow-Up:** Assigned faculty post `student_visible` replies or `internal_staff` notes and advance tickets (`assigned -> in_progress -> resolved`). Students can close resolved tickets or reopen them within a 7-day window.
- **Notifications & Administration:** In-app notifications for assignments, comments, and status transitions; administrator management of users, departments, categories, aggregate metrics, audit logs, and audited support-access reads.

### 2.2 Non-Functional Requirements
- **Accessibility & Responsiveness:** Semantic WCAG 2.2 AA markup, labeled controls, keyboard navigation, and responsive layouts.
- **Deterministic Concurrency:** SQLite `WAL` journal mode, `foreign_keys = ON`, `busy_timeout = 5000`, and `BEGIN IMMEDIATE` write transactions.
- **Minimal Dependency Footprint:** Standard Node.js cryptographic primitives (`node:crypto`) and vetted workspace dependencies audited with zero production vulnerabilities.

### 2.3 Security Requirements
- **Deny by Default:** Every protected endpoint requires a valid session and explicit role/ownership authorization on the server.
- **Tenant & Object Isolation:** Database queries enforce ownership (`created_by`), assignment (`assigned_to`), and department (`department_id`) predicates directly in SQL.
- **Cryptographic Hygiene:** Salted async `scrypt` password hashing, SHA-256 hashed 256-bit session tokens, constant-time comparisons (`crypto.timingSafeEqual`), and zero plaintext secrets in logs or source control.
- **Strict Input & Output Safety:** `.strict()` Zod 4 schemas on mutations, `100kb` JSON body cap, parameterized SQL statements, JSX contextual text escaping, and restrictive Helmet CSP.

### 2.4 Role Responsibilities Summary

| Role | Allowed Responsibilities | Explicit Restrictions |
| :--- | :--- | :--- |
| **Student** | Create complaints; view own complaints & `student_visible` comments; post public replies; close or reopen own resolved complaints (<= 7 days). | Cannot view other students' complaints; cannot view or post `internal_staff` notes; cannot assign faculty or triage tickets. |
| **Faculty** | View complaints assigned to them in their department; post `student_visible` or `internal_staff` comments; transition `assigned -> in_progress -> resolved`. | Cannot view unassigned or peer-assigned complaints; cannot view other departments; cannot assign tickets to faculty. |
| **HOD** | View all complaints in own department (including `internal_staff` notes); triage, update metadata, assign/reassign department faculty, transition status, view department metrics. | Cannot view or modify complaints or faculty belonging to another department; cannot manage global users. |
| **Administrator** | Manage users, roles, departments, categories; view aggregate counts & `audit_events`. Exceptional read via `/api/admin/support/complaints/:id` only when `support_access_enabled = 1` with mandatory audited `reason`. | Denied routine `/api/complaints` access (`403`); cannot assign faculty or mutate complaint workflow states. |

### 2.5 Core Use Cases and Workflow
1. **Submission:** Student signs in, submits a grievance to CSE / IT Support -> ticket created in `submitted` state; CSE HOD notified.
2. **Triage & Assignment:** CSE HOD reviews department queue, updates priority if needed, and assigns ticket to an active CSE Faculty member -> state becomes `assigned`; Faculty and Student notified.
3. **Investigation & Resolution:** Assigned Faculty adds an `internal_staff` diagnostic note (hidden from Student), posts a `student_visible` update, marks `in_progress`, and once fixed marks `resolved` (recording `resolved_at`).
4. **Closure or Reopen:** Student verifies fix and transitions `resolved -> closed` (terminal), or transitions `resolved -> reopened` within 7 days if the issue persists.

---

## Chapter 3 — System Architecture and Technology

### 3.1 Overall Architecture
CampusDesk is structured as an npm workspace monorepo (`apps/web`, `apps/api`, `packages/shared`) backed by local SQLite databases (`database/`) and accompanied by an isolated, opt-in vulnerability lab (`lab/vulnerable/`).

```mermaid
flowchart LR
  Browser["Browser Client (127.0.0.1)"]
  Web["React 19 SPA (apps/web :5173)"]
  Api["Secure Express 5 API (apps/api :4000)"]
  Shared["Shared Zod 4 Schemas (@campusdesk/shared)"]
  SecDb[("Secure SQLite DB (data/campusdesk-secure.db)")]

  Browser -->|"UI Navigation"| Web
  Browser -->|"REST JSON + Cookie + X-CSRF-Token"| Api
  Web -.->|"Types & Client Validation"| Shared
  Api -->|"Server Validation & State Rules"| Shared
  Api -->|"Parameterized better-sqlite3"| SecDb
```

### 3.2 Frontend and Backend Responsibilities
- **Frontend (`apps/web`):** Presentation-only React 19 Single Page Application served on `127.0.0.1:5173`. Renders role-tailored dashboards, performs client-side form UX validation using `@campusdesk/shared`, attaches `X-CSRF-Token` on state-changing requests, and relies on React JSX text encoding. Frontend checks are never treated as security boundaries.
- **Backend (`apps/api`):** Server-authoritative Express 5 REST API bound strictly to `127.0.0.1:4000` (with optional local HTTPS on `:4443`). Enforces Helmet headers, CORS/Origin checks, `100kb` JSON body limits, rate limiting, session authentication, CSRF verification, RBAC/ABAC rules, Zod `.strict()` validation, transactional SQLite persistence, and audit logging.
- **Shared Package (`packages/shared`):** Single source of truth for strict Zod 4 schemas, canonical error codes, DTO types, and the 7-state complaint transition matrix.

### 3.3 Complaint Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> submitted
  submitted --> triaged: HOD
  submitted --> assigned: HOD (POST /assign)
  triaged --> assigned: HOD (POST /assign)
  assigned --> in_progress: Faculty / HOD
  in_progress --> resolved: Faculty / HOD (requires public reply)
  resolved --> closed: Student / HOD
  resolved --> reopened: Student (<= 7 days) / HOD
  reopened --> assigned: HOD (POST /assign)
  reopened --> in_progress: Faculty / HOD
  closed --> [*]
```

### 3.4 SQLite Database Design (9-Table Schema)
Managed via versioned SQL migrations (`database/migrations/`) with `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`, and `PRAGMA busy_timeout = 5000;`:
1. `departments` — Institutional departments (`id`, uppercase `code`, `name`, `is_active`).
2. `users` — Accounts with `role` (`student|faculty|hod|admin`), `password_hash`, `department_id`, `is_active`, `support_access_enabled`, and role/department `CHECK` invariants.
3. `sessions` — Server-side sessions storing `token_hash` (SHA-256), `csrf_secret`, `expires_at`, `last_seen_at`, and `revoked_at`.
4. `complaint_categories` — Grievance categories (`Facilities`, `IT Support`, `Academics`, `Administration`, etc.).
5. `complaints` — Core grievance records (`ticket_ref`, `created_by`, `department_id`, `category_id`, `assigned_to`, `subject`, `description`, `priority`, `status`, `resolved_at`).
6. `complaint_comments` — Public (`student_visible`) and confidential (`internal_staff`) comments.
7. `complaint_status_history` — Immutable state transition log protected by `BEFORE UPDATE` and `BEFORE DELETE` SQLite `ABORT` triggers.
8. `notifications` — User-scoped workflow alerts (`is_read`, `resource_id`).
9. `audit_events` — Append-only security & governance event log protected by `BEFORE UPDATE` and `BEFORE DELETE` SQLite `ABORT` triggers.

### 3.5 Authentication and Authorization Pipeline

```mermaid
sequenceDiagram
  participant C as Client Browser
  participant M as Security Middleware (Origin, RateLimit, Auth, CSRF)
  participant R as Route & RBAC + Zod Validation
  participant DB as SQLite (Scoped SQL + Audit)

  C->>M: HTTP Request (campusdesk_session + X-CSRF-Token)
  M->>M: Check Origin allowlist & 100kb JSON limit
  M->>DB: Lookup SHA-256(token), check revoked_at, 30m idle & 8h abs expiry
  M->>M: Constant-time HMAC CSRF check (mutations)
  M->>R: Attach req.user (id, role, departmentId)
  R->>R: Enforce Role Middleware & Zod .strict() Schema
  R->>DB: Execute Scoped Parameterized SQL inside BEGIN IMMEDIATE
  DB-->>C: Sanitized JSON Envelope + Request-ID + Helmet Headers
```

### 3.6 Secure Application vs. Vulnerable Lab Isolation

```mermaid
flowchart TB
  subgraph SecureEnv["Default Secure Environment"]
    SWeb["React SPA (:5173)"]
    SApi["Secure API (:4000)<br/>Cookie: campusdesk_session"]
    SDb[("data/campusdesk-secure.db")]
    SWeb --> SApi --> SDb
  end

  subgraph LabEnv["Opt-In Isolated Vulnerability Lab (CAMPUSDESK_LAB_MODE=true, dev/test only)"]
    LApi["Lab Express Server (127.0.0.1:4001)<br/>Cookie: campusdesk_lab_session<br/>lab/vulnerable/routes & ui"]
    LDb[("data/campusdesk-lab.db")]
    LApi --> LDb
  end
```

### 3.7 Technology Stack and Verified Versions

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Runtime & Package Manager** | Node.js / npm | `v24.14.1` / `11.12.1` | Server runtime (`node:crypto`, `node:test`) & workspaces |
| **Language** | TypeScript | `^5.8.0` | Strict static typing across `shared`, `api`, `web`, and `tests` |
| **Backend Framework** | Express | `^5.1.0` | HTTP routing and middleware pipeline |
| **Security Headers** | Helmet | `^8.1.0` | CSP, `X-Content-Type-Options`, `X-Frame-Options`, Referrer-Policy |
| **Database Engine** | SQLite / `better-sqlite3` | `^13.2.0` | Synchronous transactional prepared SQLite queries |
| **Schema Validation** | Zod | `4.6.7` | Patched Zod 4 `.strict()` runtime input & query validation |
| **Frontend UI** | React / React DOM / Vite | `^19.1.0` / `^6.2.0` (`6.4.6`) | Contextual JSX rendering & SPA bundling |
| **E2E & Accessibility Testing** | `@playwright/test` / `@axe-core/playwright` | `^1.52.0` / `^4.10.0` | Real Chromium E2E role journeys, security & screenshot verification |

---

## Chapter 4 — Secure Application Implementation

Each security control in CampusDesk is implemented on the server and verified by automated tests:

### 4.1 Authentication & Password Hashing
1. **Problem:** Fast unsalted hashes and early-return login checks expose passwords offline and leak account existence via timing/error differences.
2. **Protection:** Passwords follow a 12–128 character complexity policy and are hashed asynchronously via `node:crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`) with unique 16-byte random salts and verified via `crypto.timingSafeEqual`. Unknown and inactive accounts execute `verifyDummyPassword` and return uniform `401 INVALID_CREDENTIALS` (`"Invalid email or password."`).
3. **Code Location:** `apps/api/src/utils/password.ts`, `apps/api/src/modules/auth/routes.ts`.
4. **Testing:** `tests/unit/auth-crypto.test.ts`, `tests/api/auth.test.ts` (`AUTH-01..04`), `tests/security/remediation-regression.test.ts` (`REM-05`).

### 4.2 Session Management
1. **Problem:** Predictable tokens, unhashed session storage, missing timeouts, or unrotated cookies enable session hijacking and session fixation.
2. **Protection:** Generates 256-bit random opaque tokens (`generateOpaqueToken256`), stores only SHA-256 digests in `sessions`, revokes any prior session cookie on re-login, enforces a 30-minute idle timeout and 8-hour absolute timeout, invalidates server-side on logout, and sets `HttpOnly; SameSite=Strict; Path=/` (plus `Secure` when TLS is active).
3. **Code Location:** `apps/api/src/utils/tokens.ts`, `apps/api/src/config/security.ts`, `apps/api/src/middleware/authenticate.ts`.
4. **Testing:** `tests/unit/session-lifecycle.test.ts`, `tests/api/auth.test.ts` (`AUTH-05..07`), `P6-CTRL-SESS`.

### 4.3 CSRF Protection & Origin Validation
1. **Problem:** Ambient browser cookies can be abused by cross-origin pages to forge state-changing requests.
2. **Protection:** Combines `SameSite=Strict` cookies, strict `Origin`/`Referer` allowlisting (`ALLOWED_ORIGINS`), and per-session HMAC-SHA256 synchronizer tokens (`X-CSRF-Token`) verified in constant time on all state-changing routes.
3. **Code Location:** `apps/api/src/middleware/csrf.ts`, `apps/api/src/middleware/originAndCors.ts`.
4. **Testing:** `tests/api/security-controls.test.ts` (`CSRF-01`, `CSRF-02`), `P6-CTRL-CSRF-VAL`.

### 4.4 Role-Based Access Control (RBAC)
1. **Problem:** Relying on hidden UI buttons allows low-privileged callers to invoke privileged API functions directly (BFLA).
2. **Protection:** `createRequireRolesMiddleware` and `createRejectAdminRoutineComplaintsMiddleware` enforce role permissions on every route; role claims are loaded from SQLite per request and never trusted from request bodies.
3. **Code Location:** `apps/api/src/middleware/authorize.ts`, `apps/api/src/modules/complaints/routes.ts`, `apps/api/src/modules/admin/routes.ts`.
4. **Testing:** `tests/api/authorization.test.ts` (`AUTHZ-03`, `AUTHZ-09`), `REM-02`, `P6-CD-LAB-02`.

### 4.5 Object-Level Authorization (BOLA Prevention)
1. **Problem:** Fetching complaints solely by UUID (`WHERE id = ?`) exposes private peer grievances.
2. **Protection:** `findScopedComplaintRow` and `listScopedComplaints` embed caller identity predicates (`WHERE c.id = ? AND c.created_by = ?` for students; `WHERE c.id = ? AND c.assigned_to = ? AND c.department_id = ?` for faculty) and return `404 NOT_FOUND` on mismatch; `hydrateComplaintDetail` strips `internal_staff` notes for students.
3. **Code Location:** `apps/api/src/db/complaintRepo.ts`.
4. **Testing:** `tests/api/authorization.test.ts` (`AUTHZ-01..05`), `tests/api/complaints.test.ts` (`COMP-03`), `REM-01`.

### 4.6 Department-Level Authorization
1. **Problem:** Staff in one academic department accessing or assigning complaints/faculty in another department.
2. **Protection:** HOD queries require `WHERE c.department_id = ?` matching the HOD's department, and `findDepartmentUserForAssignment` verifies the target faculty member belongs to the same department and is active.
3. **Code Location:** `apps/api/src/db/complaintRepo.ts`, `apps/api/src/modules/complaints/service.ts`.
4. **Testing:** `tests/api/authorization.test.ts` (`AUTHZ-06..08`), `REM-02`.

### 4.7 Strict Input Validation & Body Limits
1. **Problem:** Malformed UUIDs, mass-assignment fields, type confusion, and multi-megabyte JSON payloads.
2. **Protection:** Patched `zod@4.6.7` schemas with `.strict()` reject unknown keys (`400 VALIDATION_ERROR`), `validateUuidParam` enforces RFC 4122 UUIDv4 (`400 INVALID_UUID`), and `bodyAndContentType` enforces `application/json` and a `100kb` payload limit (`413`).
3. **Code Location:** `packages/shared/src/schemas/`, `apps/api/src/middleware/validate.ts`, `apps/api/src/middleware/bodyAndContentType.ts`.
4. **Testing:** `tests/unit/schemas-strict.test.ts`, `tests/unit/zod4-migration-regression.test.ts`, `P6-CTRL-CSRF-VAL`.

### 4.8 SQL Injection Prevention
1. **Problem:** Concatenating search or sort strings into SQL allows query manipulation.
2. **Protection:** 100% of queries in `apps/api/src/db/` use `better-sqlite3` bound `?` parameters, `escapeLikePattern` escapes `\`, `%`, and `_` (`LIKE ? ESCAPE '\\'`), and dynamic sorting uses validated enums mapped through static `CASE WHEN ? = ...` SQL clauses.
3. **Code Location:** `apps/api/src/db/complaintRepo.ts`, `apps/api/src/utils/sql.ts`.
4. **Testing:** `tests/api/security-controls.test.ts` (`INJ-01`), `REM-04`, `P6-CD-LAB-04`.

### 4.9 Cross-Site Scripting (XSS) Prevention
1. **Problem:** Rendering untrusted grievance text as raw HTML executes attacker JavaScript in staff/student browsers.
2. **Protection:** API responses are strictly `application/json` (`nosniff`), and `apps/web/src/` renders all complaint fields, comments, and user names via React 19 JSX text interpolation with zero occurrences of `dangerouslySetInnerHTML` or `innerHTML`.
3. **Code Location:** `apps/web/src/pages/`, `apps/web/src/components/`.
4. **Testing:** `REM-03`, `tests/e2e/security-remediation.spec.ts`, `P6-CTRL-BROWSER`.

### 4.10 Security Headers and Content Security Policy (CSP)
1. **Problem:** Missing browser security directives weaken defense-in-depth against inline scripts, clickjacking, and MIME sniffing.
2. **Protection:** Helmet sets `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, and conditional HSTS on HTTPS.
3. **Code Location:** `apps/api/src/middleware/securityHeaders.ts`.
4. **Testing:** `HEAD-01` in `tests/api/security-controls.test.ts`, `P6-CTRL-BROWSER`.

### 4.11 Authentication Rate Limiting
1. **Problem:** Unthrottled login endpoints permit credential stuffing and brute-force guessing.
2. **Protection:** `LoginRateLimiter` tracks sliding 60-second windows per `(ip, email)` (`maxEmailIpFailures = 5`) and per `ip` (`maxIpAttempts = 20`), returning `429 RATE_LIMITED` with `Retry-After` and logging `RATE_LIMIT_TRIGGERED` without locking out legitimate users on other IPs.
3. **Code Location:** `apps/api/src/middleware/rateLimit.ts`, `apps/api/src/config/security.ts`.
4. **Testing:** `AUTH-08`, `REM-05`, `tests/e2e/security-remediation.spec.ts`.

### 4.12 Append-Only Audit Logging
1. **Problem:** Missing or mutable logs undermine incident investigation and privileged support oversight.
2. **Protection:** Security-relevant events (logins, failures, rate limits, access denials, assignments, status changes, admin user updates, and fail-closed admin support reads) are written to `audit_events` with minimized metadata (email SHA-256 prefixes, never passwords/tokens) and protected by SQLite `ABORT` triggers against `UPDATE`/`DELETE`.
3. **Code Location:** `apps/api/src/db/auditRepo.ts`, `database/migrations/001_initial_schema.sql`.
4. **Testing:** `AUD-04` in `tests/unit/db-integrity.test.ts`, `COMP-05`, `role-journeys.spec.ts`.

### 4.13 Safe Error Handling
1. **Problem:** Stack traces, file paths, and raw SQLite errors aid attackers in reconnaissance.
2. **Protection:** Central error middleware maps `AppError` codes to canonical JSON error envelopes with `requestId` correlation and returns a generic `500 INTERNAL_ERROR` message for unexpected exceptions.
3. **Code Location:** `apps/api/src/middleware/errorHandler.ts`, `apps/api/src/utils/http.ts`.
4. **Testing:** `ERR-01` in `tests/api/security-controls.test.ts`.

### 4.14 Atomic Database Transactions
1. **Problem:** Partial multi-table writes leave ticket state, status history, notifications, and audit records inconsistent.
2. **Protection:** `runInImmediateTransaction` wraps multi-step mutations inside SQLite `BEGIN IMMEDIATE ... COMMIT / ROLLBACK`, guaranteeing all-or-nothing persistence and collision-free sequential `ticket_ref` generation.
3. **Code Location:** `apps/api/src/db/connection.ts`, `apps/api/src/modules/complaints/service.ts`.
4. **Testing:** `DB-02` in `tests/unit/db-integrity.test.ts`.

---

## Chapter 5 — Vulnerability Lab

### 5.1 Purpose and Containment Architecture
To demonstrate how real-world vulnerabilities arise, how VAPT analysts validate them, and how secure engineering prevents them—without ever weakening the main application—CampusDesk provides a separate, opt-in vulnerability lab under `lab/vulnerable/`.

Containment rules enforced in `lab/vulnerable/config/env.ts` and `lab/vulnerable/api/server.ts`:
- Requires explicit `CAMPUSDESK_LAB_MODE=true`.
- Refuses startup unless `NODE_ENV` is `'development'` or `'test'` (blocks `'production'`).
- Enforces exact loopback check `HOST === '127.0.0.1'` on port `4001`.
- Connects exclusively to `data/campusdesk-lab.db` using `campusdesk_lab_session` and `CAMPUSDESK_LAB_SECRET`.
- Uses synthetic `@campus.edu` fixtures and bounded, non-destructive proofs of concept.

### 5.2 Five Implemented Vulnerability Scenarios

#### 1. `CD-LAB-01` — Broken Object-Level Authorization (BOLA / IDOR)
- **Definition:** An API endpoint retrieves a sensitive object by user-supplied ID without verifying caller ownership or role scope.
- **Classifications:** OWASP API1:2023 (Broken Object Level Authorization) / CWE-639.
- **Vulnerable Endpoint:** `GET /lab/api/complaints/:id` (`lab/vulnerable/routes/complaints.ts`).
- **Root Cause:** Executes `SELECT c.* ... WHERE c.id = ?` after `requireLabAuth` without checking `c.created_by = req.labUser.id`.
- **Controlled PoC & Observed Lab Behavior:** Authenticated as `student2@campus.edu`, requesting Student 1's complaint (`11111111-1111-4111-8111-000000000001`) returns `HTTP 200 OK` with Student 1's full grievance subject, description, and creator email.
- **Security Impact:** High confidentiality breach of private student grievances across peers.
- **Evidence:** `lab/reports/CD-LAB-01.md`, `lab/evidence/screenshots/lab-02-bola-idor.png`.

#### 2. `CD-LAB-02` — Broken Function-Level Authorization (BFLA)
- **Definition:** A privileged administrative/management endpoint verifies authentication but omits server-side role checks.
- **Classifications:** OWASP API5:2023 (Broken Function Level Authorization) / CWE-285.
- **Vulnerable Endpoint:** `POST /lab/api/complaints/:id/assign` (`lab/vulnerable/routes/complaints.ts`).
- **Root Cause:** Uses `requireLabAuth` with zero verification that `req.labUser.role` is `'hod'`.
- **Controlled PoC & Observed Lab Behavior:** Authenticated as `student1@campus.edu`, posting `{ "facultyId": "d1d2d3d4-3333-4333-8333-000000000001" }` on unassigned ticket `11111111-1111-4111-8111-000000000003` returns `HTTP 200 OK` and mutates `status` to `'assigned'`.
- **Security Impact:** Unauthorized workflow manipulation and disruption of departmental triage queues.
- **Evidence:** `lab/reports/CD-LAB-02.md`, `lab/evidence/screenshots/lab-03-bfla.png`.

#### 3. `CD-LAB-03` — Stored Cross-Site Scripting (Stored XSS)
- **Definition:** User-supplied markup is stored in the database and later interpolated unescaped into HTML served to other users.
- **Classifications:** OWASP Top 10 A03:2021 (Injection) / CWE-79.
- **Vulnerable Endpoints:** `POST /lab/api/complaints` and `GET /lab/complaints/:id/view` (`lab/vulnerable/ui/view.ts`).
- **Root Cause:** Direct template interpolation `${complaint.description}` inside an HTML page with no HTML entity encoding and no `Content-Security-Policy` header.
- **Controlled PoC & Observed Lab Behavior:** Submitting harmless marker `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>` and opening `/lab/complaints/:id/view` injects `#xss-marker` into the live DOM and logs `"XSS Executed"` in the browser console (zero external callbacks or cookie access).
- **Security Impact:** Arbitrary JavaScript execution within the viewing staff/student browser origin.
- **Evidence:** `lab/reports/CD-LAB-03.md`, `lab/evidence/screenshots/lab-04-stored-xss.png`.

#### 4. `CD-LAB-04` — SQL Injection (Read-Only Bounded Search)
- **Definition:** Untrusted input is concatenated directly into a SQL statement, allowing attackers to alter query predicates.
- **Classifications:** OWASP Top 10 A03:2021 (Injection) / CWE-89.
- **Vulnerable Endpoint:** `GET /lab/api/complaints/search?q=...` (`lab/vulnerable/routes/complaints.ts`).
- **Root Cause:** String interpolation `SELECT id, ticket_ref, subject, status FROM complaints WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`.
- **Controlled PoC & Observed Lab Behavior:** Querying `q=NoSuchKeyword12345' OR '1'='1` injects a boolean tautology, returning `HTTP 200 OK` with 4 seeded complaint summaries across departments (bounded safely to 4 non-sensitive columns, single-statement `db.prepare().all()`, and `LIMIT 5`).
- **Security Impact:** Unauthorized cross-department disclosure of complaint subjects/statuses via query manipulation.
- **Evidence:** `lab/reports/CD-LAB-04.md`, `lab/evidence/screenshots/lab-05-sqli.png`.

#### 5. `CD-LAB-05` — User Enumeration & Authentication Abuse
- **Definition:** Authentication endpoints reveal whether an account exists via distinct responses and fail to throttle repeated login attempts.
- **Classifications:** OWASP Top 10 A07:2021 (Identification and Authentication Failures) / CWE-204 & CWE-307.
- **Vulnerable Endpoint:** `POST /lab/api/auth/login` (`lab/vulnerable/routes/auth.ts`).
- **Root Cause:** Returns `"User not found"` when the email lookup misses versus `"Wrong password"` when password verification fails, and applies no rate limiter.
- **Controlled PoC & Observed Lab Behavior:** Probing a nonexistent synthetic email versus `student1@campus.edu` returns distinct `401` messages, and 6 rapid failed attempts all return `401` with zero `429` throttling.
- **Security Impact:** Confirms valid institutional accounts for targeted phishing or credential stuffing.
- **Evidence:** `lab/reports/CD-LAB-05.md`, `lab/evidence/screenshots/lab-06-auth-enum.png`.


---

## Chapter 6 — Vulnerability Assessment and Penetration Testing

### 6.1 Assessment Scope, Environments & Rules of Engagement
Phase 4 conducted a controlled, comparative VAPT engagement across:
- **Vulnerable Lab Target:** `http://127.0.0.1:4001` (`data/campusdesk-lab.db`, cookie `campusdesk_lab_session`)
- **Secure Application Target:** `http://127.0.0.1:4000` & `http://127.0.0.1:5173` (`data/campusdesk-secure.db`, cookie `campusdesk_session`)

**Rules of Engagement:** Loopback-only (`127.0.0.1`), pre-seeded synthetic `@campus.edu` identities only, single-statement read-only SQL probes (`LIMIT 5`), harmless local DOM XSS markers, max 6-request login bursts, automatic state restoration after BFLA mutation tests, and strict redaction of passwords, session cookies, and CSRF tokens in HTTP dossiers (`lab/evidence/vapt/`).

### 6.2 Testing Methodology
Each scenario was tested via automated HTTP probing (`lab/tests/vapt-execution.ts`) and real Chromium browser automation (`tests/e2e/capture-vapt-evidence.spec.ts`), recording raw redacted request/response pairs (`lab/evidence/vapt/CD-LAB-01..05/raw-traffic.json`), DOM/console state, and SQLite before/after row state in `lab/reports/VAPT_EXECUTION_REGISTER.md`.

### 6.3 VAPT Findings, Secure Counterpart Comparison & Verified CVSS v3.1 Ratings

All CVSS v3.1 base scores were mathematically verified against the FIRST.org CVSS v3.1 specification (`lab/reports/VAPT_SUMMARY.md` and `lab/reports/CD-LAB-01..05-VAPT.md`):

| Vuln ID | Vulnerability | CVSS v3.1 Vector | CVSS v3.1 | Severity | Observed Lab Response (`:4001`) | Observed Secure Response (`:4000` / `:5173`) |
| :--- | :--- | :--- | :---: | :--- | :--- | :--- |
| **CD-LAB-01** | BOLA / IDOR | `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N` | **6.5** | Medium | `200 OK` — Disclosed Student 1 narrative & email to Student 2 | `404 NOT_FOUND` — `"Complaint not found."` (zero data disclosed) |
| **CD-LAB-02** | BFLA | `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:L` | **5.4** | Medium | `200 OK` — Student mutated ticket to `status='assigned'` | `403 FORBIDDEN` — Blocked by `requireHod`; DB row unchanged |
| **CD-LAB-03** | Stored XSS | `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N` | **5.4** | Medium | `200 OK text/html` — `#xss-marker` in DOM, `<script>` executed, no CSP | `application/json` + Helmet CSP (`script-src 'self'`) + React text encoding |
| **CD-LAB-04** | SQL Injection | `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` | **5.3** | Medium | `200 OK` — Tautology `' OR '1'='1` returned 4 cross-dept rows | `200 OK` — Parameterized `LIKE ? ESCAPE '\\'` returned `0` rows |
| **CD-LAB-05** | User Enum & Auth Abuse | `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` | **5.3** | Medium | `401` `"User not found"` vs `"Wrong password"`; 6/6 unthrottled | Uniform `401` `"Invalid email or password."` + `429` on 6th attempt |

### 6.4 Lab Isolation Checks During VAPT
Source and runtime checks (`lab/evidence/vapt/isolation-verification.json`) confirmed that `/lab/*` routes return `404` on the secure API (`:4000`), session cookies and secrets are completely segregated, and lab startup fails closed without `CAMPUSDESK_LAB_MODE=true`.

---

## Chapter 7 — Security Remediation

To preserve academic demonstration capability, the vulnerable routes in `lab/vulnerable/` remain intentionally vulnerable on `:4001`, while all five vulnerabilities are remediated and enforced in the secure CampusDesk codebase (`apps/api`, `apps/web`, `packages/shared`):

### 7.1 `CD-LAB-01` — BOLA / IDOR Remediation
- **Vulnerable Lab Code:** `lab/vulnerable/routes/complaints.ts` queries `WHERE c.id = ?` with no ownership or department predicate.
- **Secure Application Code:** `apps/api/src/modules/complaints/routes.ts` (`GET /api/complaints/:id`) delegates to `findScopedComplaintRow` in `apps/api/src/db/complaintRepo.ts`, enforcing `WHERE c.id = ? AND c.created_by = ?` (Student), `WHERE c.id = ? AND c.assigned_to = ? AND c.department_id = ?` (Faculty), and `WHERE c.id = ? AND c.department_id = ?` (HOD), while `createRejectAdminRoutineComplaintsMiddleware` blocks routine Admin reads (`403`).
- **How Attack Is Prevented:** Unauthorized UUID probes fail at the SQL query layer and return `404 NOT_FOUND` with zero field leakage; `hydrateComplaintDetail` excludes `internal_staff` notes for students.
- **Evidence:** `evidence/remediation/CD-LAB-01-REMEDIATION.md`, `evidence/remediation/screenshots/rem-01-student-permitted-access.png`, `rem-02-cross-student-access-denied.png`.

### 7.2 `CD-LAB-02` — BFLA Remediation
- **Vulnerable Lab Code:** `lab/vulnerable/routes/complaints.ts` (`POST /:id/assign`) checks only `requireLabAuth`.
- **Secure Application Code:** `apps/api/src/modules/complaints/routes.ts` (`POST /api/complaints/:id/assign`) attaches `requireHod` (`createRequireRolesMiddleware(deps.db, deps.now, 'hod')`), `deps.csrf`, and `validateBody(assignComplaintSchema)`, and `assignComplaintService` (`apps/api/src/modules/complaints/service.ts`) executes inside `runInImmediateTransaction` verifying complaint department ownership and active same-department faculty membership.
- **How Attack Is Prevented:** Student and Faculty requests are rejected at middleware (`403 FORBIDDEN`) and cross-department HOD requests fail scoping (`404 NOT_FOUND`) before any database write can occur.
- **Evidence:** `evidence/remediation/CD-LAB-02-REMEDIATION.md`, `rem-03-unauthorized-assignment-denied.png`, `rem-04-authorized-hod-assignment.png`.

### 7.3 `CD-LAB-03` — Stored XSS Remediation
- **Vulnerable Lab Code:** `lab/vulnerable/ui/view.ts` interpolates `${complaint.description}` directly into raw `text/html` without escaping or CSP.
- **Secure Application Code:** `apps/api` serves strictly `application/json` with `X-Content-Type-Options: nosniff` and Helmet CSP (`default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'` in `apps/api/src/middleware/securityHeaders.ts`), while `apps/web/src/` renders all untrusted strings through React 19 JSX text nodes (verified zero `dangerouslySetInnerHTML` or `innerHTML` sinks).
- **How Attack Is Prevented:** Markup characters (`<`, `>`, `&`, `"`, `'`) are rendered as inert text nodes (`#xss-marker` count = `0` in Playwright DOM inspection), and CSP blocks inline scripts as defense-in-depth.
- **Evidence:** `evidence/remediation/CD-LAB-03-REMEDIATION.md`, `rem-05-stored-xss-safe-rendering.png`.

### 7.4 `CD-LAB-04` — SQL Injection Remediation
- **Vulnerable Lab Code:** `lab/vulnerable/routes/complaints.ts` interpolates `${q}` directly into the `WHERE` clause.
- **Secure Application Code:** `listScopedComplaints` (`apps/api/src/db/complaintRepo.ts`) uses parameterized `better-sqlite3` statements (`c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\'`) with `escapeLikePattern` (`apps/api/src/utils/sql.ts`), strict Zod query validation (`complaintListQuerySchema`), and static `CASE` sort expressions.
- **How Attack Is Prevented:** SQLite binds `NoSuchKeyword12345' OR '1'='1` strictly as a literal string value rather than executable SQL syntax, returning `0` matching rows.
- **Evidence:** `evidence/remediation/CD-LAB-04-REMEDIATION.md`, `rem-06-sqli-literal-search.png`.

### 7.5 `CD-LAB-05` — User Enumeration & Authentication Abuse Remediation
- **Vulnerable Lab Code:** `lab/vulnerable/routes/auth.ts` returns distinct `"User not found"` vs `"Wrong password"` errors with zero rate limiting.
- **Secure Application Code:** `apps/api/src/modules/auth/routes.ts` executes `verifyDummyPassword` (`apps/api/src/utils/password.ts`) when a user is missing or inactive, returns uniform `401 INVALID_CREDENTIALS` (`"Invalid email or password."`), and enforces `LoginRateLimiter` (`apps/api/src/middleware/rateLimit.ts`: `5` failures per `ip|email` and `20` attempts per `ip` per `60s` window -> `429 RATE_LIMITED` with `Retry-After`).
- **How Attack Is Prevented:** Attacker probes receive identical status codes and messages regardless of account existence and are throttled with `HTTP 429` on the 6th rapid failure.
- **Evidence:** `evidence/remediation/CD-LAB-05-REMEDIATION.md`, `rem-07-generic-auth-failure.png`, `rem-08-auth-rate-limit.png`, `rem-09-normal-login-dashboard.png`.

---

## Chapter 8 — Independent Security Verification

Phase 6 executed an independent verification-only assessment (`tests/security/phase6-independent-verification.ts` and `tests/e2e/phase6-security-verification.spec.ts`) without modifying application code:

1. **Five Attack Revalidations (`P6-CD-LAB-01..05`):** Re-executed all five Phase 4 PoCs against both environments. All five remained reproducible on `:4001` and all five failed safely against `:4000` / `:5173` (`evidence/phase-6/http-evidence/revalidation-01..05-*.json`).
2. **Authentication & Session Controls (`P6-CTRL-SESS`):** Verified cookie attributes (`HttpOnly; SameSite=Strict; Path=/`), session token rotation and prior-token revocation upon re-login (`401` on old cookie), server-side logout invalidation, and deterministic 30-minute idle expiry (`401` at +31 minutes).
3. **CSRF, Origin & Request Validation (`P6-CTRL-CSRF-VAL`):** Verified missing `X-CSRF-Token` rejection (`403`), disallowed `Origin: https://evil.example.com` rejection (`403`), invalid UUID path rejection (`400`), unknown JSON property rejection (`400`), and oversized `>100kb` JSON body rejection (`413`).
4. **Security Headers & Browser XSS Verification (`P6-CTRL-BROWSER`):** Verified `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin` on live HTTP responses, zero dangerous HTML sinks across `apps/web/src/`, and Playwright Chromium verification confirming `0` `#xss-marker` DOM nodes and `0` console executions (`evidence/phase-6/screenshots/p6-01..04-*.png`).
5. **Lab Isolation Verification (`P6-ISOLATION`):** Verified `loadLabConfig` throws `[LAB FATAL]` when `CAMPUSDESK_LAB_MODE` is unset, when `NODE_ENV=production`, or when `HOST=0.0.0.0`; confirmed `/lab/*` returns `404` on `:4000`; and confirmed `0` imports of `lab/` across `apps/api/src/` and `apps/web/src/` (`evidence/phase-6/ISOLATION-VERIFICATION.md`).
6. **Assessment Scope Statement:** No unresolved critical, high, medium, or low security findings were reported within the tested scope of the secure CampusDesk application (`evidence/phase-6/FINDINGS-AND-LIMITATIONS.md`). As in any security assessment, verification demonstrates compliance within the tested threat model rather than claiming absolute elimination of all theoretically possible defects.

---

## Chapter 9 — Testing and Results

All verification commands were executed in Phase 6 on Node.js `v24.14.1` (Windows 11 x64) and Playwright Chromium. Because suites exercise distinct layers and granularity, test counts are reported separately by suite (`evidence/phase-6/REGRESSION-RESULTS.md`):

### 9.1 Build, Static Typecheck & Production Dependency Audit

| Verification Check | Command | Target Scope | Result | Exit Code |
| :--- | :--- | :--- | :--- | :---: |
| **TypeScript Typecheck** | `npm run typecheck` | `@campusdesk/shared`, `@campusdesk/api`, `@campusdesk/web` | Pass (0 errors) | `0` |
| **Production Build** | `npm run build` | `tsc` + Vite 6 bundle (2.71s) | Pass | `0` |
| **Dependency Security Audit** | `npm audit --omit=dev` | Production dependency graph (`zod@4.6.7`) | **0 vulnerabilities** | `0` |

### 9.2 Node.js Unit, API, Lab & Security Suites

| Suite Category | Command | Suites | Tests Passed | Tests Failed | Duration | Exit Code |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Unit Tests** (`scrypt`, SQLite PRAGMAs/triggers, Zod 4 strict schemas, state machine, sessions) | `npm run test:unit` | 7 | **46** | 0 | ~0.80s | `0` |
| **API Integration Tests** (Auth, RBAC/ABAC, lifecycle, CSRF, headers, parameterization, errors) | `npm run test:api` | 4 | **27** | 0 | 4.39s | `0` |
| **Isolated Lab Comparative Tests** (`LAB-01..09`) | `npm run test:lab` | 1 | **8** | 0 | 1.41s | `0` |
| **Phase 5 Remediation Regression Tests** (`REM-01..05`) | `npm run test:security` | 1 | **5** | 0 | 1.85s | `0` |
| **Phase 6 Independent Verification Runner** (`P6-*`) | `npx tsx tests/security/phase6-independent-verification.ts` | 1 | **9** | 0 | ~4.0s | `0` |

### 9.3 Playwright Chromium End-to-End & Visual Security Suites

| Playwright Spec File | Purpose | Tests Passed | Tests Failed | Duration | Exit Code |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `tests/e2e/role-journeys.spec.ts` | Student -> HOD -> Faculty -> Student lifecycle, internal note isolation, Admin governance & audited support access | **2** | 0 | 13.8s | `0` |
| `tests/e2e/capture-evidence.spec.ts` | Phase 2.5 4-role UI workflows & security evidence screenshots | **1** | 0 | 15.4s | `0` |
| `tests/e2e/capture-lab-evidence.spec.ts` | Phase 3 isolated vulnerability lab UI demonstrations (`CD-LAB-01..05`) | **1** | 0 | 10.1s | `0` |
| `tests/e2e/capture-vapt-evidence.spec.ts` | Phase 4 VAPT proof-of-concept browser evidence | **1** | 0 | 9.7s | `0` |
| `tests/e2e/security-remediation.spec.ts` | Phase 5 attack-reproduction & 9 remediation screenshots | **1** | 0 | 11.5s | `0` |
| `tests/e2e/phase6-security-verification.spec.ts` | Phase 6 independent browser DOM XSS, rate-limit, SQLi & BOLA checks | **1** | 0 | 11.1s | `0` |

---

## Chapter 10 — Limitations and Future Enhancements

### 10.1 Documented Architectural Limitations
1. **In-Memory Rate Limiter State:** `LoginRateLimiter` maintains sliding-window counters in process memory. This suits CampusDesk's single-instance SQLite architecture, whereas horizontal multi-instance deployment would require a shared store (such as Redis) to prevent per-node quota multiplication.
2. **Non-Mathematical Constant-Time Authentication:** Executing `verifyDummyPassword` (`scrypt`) + `timingSafeEqual` eliminates gross early-return timing discrepancies for unknown/suspended users, but Node.js garbage collection, SQLite B-tree lookups, and OS scheduling do not provide formal hardware-level constant-time guarantees. Online timing attacks are further bounded by `LoginRateLimiter`.
3. **Plain-Text-Only Grievance Content:** Complaint descriptions and comments are stored and rendered strictly as plain text. Formatted rich text and file attachments are intentionally excluded to eliminate HTML-parser and file-upload attack surfaces.
4. **Local HTTP Development vs. HTTPS Deployment:** During local `127.0.0.1` HTTP testing (`isTls = false`), the `Secure` cookie attribute and `Strict-Transport-Security` (HSTS) header are disabled so loopback HTTP browsers can transmit `campusdesk_session`; both activate automatically when TLS mode (`npm run start:https`) is enabled.

### 10.2 Future Enhancements (Not Implemented in Current Scope)
- **WebAuthn / Passkey Multi-Factor Authentication (MFA)** for HOD and Administrator accounts.
- **Distributed Rate Limiting & Centralized SIEM Log Shipping** for multi-node deployments.
- **Sandboxed Object-Storage Attachments** with server-side MIME magic-byte verification, randomized keys, and `Content-Disposition: attachment` on a separate cookieless domain.
- **Automated Scheduled Session & Expired-Notification Pruning** background worker.

---

## Chapter 11 — Conclusion

CampusDesk demonstrates end-to-end secure software engineering across the complete CIA 3 lifecycle:
1. **What Was Developed:** A full-stack React 19, Express 5, TypeScript, Zod 4.6.7, and SQLite university grievance management system supporting Student, Faculty, HOD, and Administrator workflows alongside a strictly isolated educational vulnerability lab.
2. **Vulnerabilities Identified & Assessed:** Five high-impact web/API flaws—BOLA (`CD-LAB-01`, CVSS 6.5), BFLA (`CD-LAB-02`, CVSS 5.4), Stored XSS (`CD-LAB-03`, CVSS 5.4), SQL Injection (`CD-LAB-04`, CVSS 5.3), and User Enumeration / Unthrottled Authentication (`CD-LAB-05`, CVSS 5.3)—were safely demonstrated and assessed in `lab/vulnerable/`.
3. **Controls Implemented & Verified:** SQL-scoped object/department ownership, server-side RBAC middleware, atomic `BEGIN IMMEDIATE` transactions, parameterized SQLite statements with `LIKE` wildcard escaping, React contextual output encoding, restrictive Helmet CSP, salted async `scrypt` with dummy-hash parity, `HttpOnly; SameSite=Strict` rotated sessions, HMAC CSRF tokens, sliding-window rate limiting, and append-only SQLite audit triggers neutralized every tested attack vector while preserving 100% functional regression and zero production dependency vulnerabilities.

---

## References

1. **OWASP Foundation.** *OWASP Top 10:2021 — The Ten Most Critical Web Application Security Risks.* https://owasp.org/Top10/
2. **OWASP Foundation.** *OWASP API Security Top 10 — 2023 Edition (API1:2023 BOLA, API5:2023 BFLA).* https://owasp.org/API-Security/editions/2023/en/0x11-t10/
3. **MITRE Corporation.** *Common Weakness Enumeration (CWE):*
   - CWE-79: Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting') — https://cwe.mitre.org/data/definitions/79.html
   - CWE-89: Improper Neutralization of Special Elements used in an SQL Command ('SQL Injection') — https://cwe.mitre.org/data/definitions/89.html
   - CWE-204: Observable Response Discrepancy — https://cwe.mitre.org/data/definitions/204.html
   - CWE-285: Improper Authorization — https://cwe.mitre.org/data/definitions/285.html
   - CWE-307: Improper Restriction of Excessive Authentication Attempts — https://cwe.mitre.org/data/definitions/307.html
   - CWE-352: Cross-Site Request Forgery (CSRF) — https://cwe.mitre.org/data/definitions/352.html
   - CWE-639: Authorization Bypass Through User-Controlled Key — https://cwe.mitre.org/data/definitions/639.html
4. **FIRST.org, Inc.** *Common Vulnerability Scoring System v3.1: Specification Document.* https://www.first.org/cvss/v3.1/specification-document
5. **Node.js Documentation.** *Crypto Module (`crypto.scrypt`, `crypto.timingSafeEqual`, `crypto.randomBytes`).* https://nodejs.org/api/crypto.html
6. **Zod Documentation.** *Zod v4 TypeScript-First Schema Validation.* https://zod.dev/
7. **Helmet.js Documentation.** *Secure Express Apps by Setting HTTP Response Headers.* https://helmetjs.github.io/
8. **SQLite Consortium.** *Write-Ahead Logging (WAL) and Foreign Key Support.* https://www.sqlite.org/wal.html
9. **React Documentation.** *React DOM Security & JSX Text Escaping.* https://react.dev/
10. **Microsoft Playwright.** *Playwright End-to-End Testing Documentation.* https://playwright.dev/docs/intro
