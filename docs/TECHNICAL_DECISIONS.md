# CampusDesk — Architecture Decision Records (ADRs)

**Document Version:** 1.1  
**Status:** Reconciled Phase 1A Technical Baseline  
**Project:** CampusDesk — Secure University Student Services and Grievance Management System

---

## ADR-001: Monorepo Architecture with npm Workspaces

### Context
CampusDesk consists of a React 19 Single Page Application (`apps/web`), an Express 5 REST API (`apps/api`), shared validation contracts (`packages/shared`), a SQLite database layer (`database/`), and an isolated vulnerability laboratory (`lab/vulnerable/`). We need a cohesive codebase that shares Zod schemas and TypeScript contracts without multi-repo synchronization drift.

### Decision
Adopt an **npm-workspaces monorepo** (`workspaces: ["apps/*", "packages/*"]`) managed from the repository root, with `database/`, `lab/vulnerable/`, `tests/`, `docs/`, and `evidence/` organized cleanly at root level and referenced via explicit TypeScript paths/relative imports.

### Rationales & Alternatives
- **Alternative Considered: Multi-Repository Architecture.** Rejected due to schema drift and multi-repo setup overhead.
- **Alternative Considered: Monolithic Express SSR (EJS/Pug).** Rejected because a decoupled React SPA mirrors modern university portals and cleanly demonstrates XSS, CSRF, and API authorization controls.

---

## ADR-002: SQLite Engine & Database Driver Selection (`better-sqlite3 ^13.2.0`)

### Context
The application requires a locally runnable relational database with strict foreign key enforcement, WAL concurrency, and `BEGIN IMMEDIATE` transactional integrity on Windows x64 without requiring Visual Studio C++ Build Tools.

### Decision
Standardize on **`better-sqlite3` (`^13.2.0`)** as the sole authoritative SQLite driver (`database/client.ts`), removing `node:sqlite` primary-driver ambiguity. Every database connection (`campusdesk-secure.db` and `campusdesk-lab.db`) MUST execute:
```sql
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
```

### Rationales & Alternatives
- **Empirical Phase 1A R2 Smoke Test Result:** On 30 November 2026, `better-sqlite3@13.2.0` (`node-addon-api@8.9.2`) was installed and tested in an isolated external temporary directory on this workstation (Windows 11 x64, Node.js `v24.14.1`, `IsAdmin: False`). It installed in 1s using bundled prebuilt `prebuilds/win32-x64.node` (`"gypfile": false`, SQLite `3.54.1`) with **zero native compilation and zero VS Build Tools**, and passed all 6 verification checks (DB creation, `WAL` mode, `PRAGMA foreign_keys = ON`, prepared statement SQLi immunity, `SQLITE_CONSTRAINT_FOREIGNKEY` enforcement, transaction commit, and error-triggered rollback).
- **Alternative Considered: `node:sqlite` (Node.js built-in `DatabaseSync`).** Rejected as primary driver because Node 24 marks it `Stability: 1.1 - Active development`.
- **Alternative Considered: PostgreSQL / MySQL via Docker.** Rejected due to unnecessary external service overhead.

---

## ADR-003: Password Hashing, Timing Defense & Composite Throttling (Mandatory Issue #3)

### Context
User authentication requires slow, memory-hard password hashing, non-blocking Express execution, resistance to account enumeration via response content, error status codes, or timing side channels, and protection against account-lockout DoS.

### Decision
1. **Async Salted `scrypt`:** Use `promisify(crypto.scrypt)` (`N=16384, r=8, p=1, keylen=64, maxmem: 64 * 1024 * 1024`) with 16-byte random salts (`crypto.randomBytes(16)`), a bounded concurrency semaphore (preventing libuv pool exhaustion), and buffer-length-checked `crypto.timingSafeEqual`. Synchronous `scryptSync` is prohibited.
2. **Universal Dummy Hash Execution:** Execute async `scrypt` + `timingSafeEqual` against a startup-generated non-secret dummy salt/hash on **all** authentication failure paths: unknown email, suspended account (`is_active = 0`), and internally flagged accounts.
3. **Generic Response Parity:** Wrong password, unknown email, and `is_active = 0` return the exact same `401 Unauthorized` envelope (`code: "INVALID_CREDENTIALS"`, `message: "Invalid email or password."`).
4. **Composite `(ip, normalized_email)` Rate Limiting:** Replace account-only `429` lockout (which creates an enumeration oracle and DoS vector) with composite `(ip, normalized_email)` throttling (**5 failures / 60s**) plus a **per-IP ceiling** (**20 attempts / 60s**), returning uniform `429 RATE_LIMITED` (`Retry-After`) identically whether or not the email exists in `users`.
5. **Statistical Timing Evaluation (`AUTH-03`):** Verified by a unit test asserting dummy `scrypt` execution plus `N >= 30` interleaved API samples comparing median and p95 latency deltas within bounded localhost tolerance (explicitly documenting residual SQLite write jitter under the localhost threat model).

### Rationales & Alternatives
- **Alternative Considered: `bcrypt` / `argon2`.** Rejected due to native `node-gyp` build dependencies on Windows.
- **Cost Parameter Trade-off (`N=16384` vs `N=32768`):** `N=16384` (16 MiB) meets RFC 7914 / OWASP scrypt baselines with low localhost test latency; `maxmem: 64 * 1024 * 1024` explicitly permits raising `N` to `32768` in Phase 2 if Windows x64 benchmarks stay `<200ms`.

---

## ADR-004: Session Authentication Model (Server-Side Opaque Hashed Sessions)

### Context
We must track authenticated user state with immediate server-side revocation on logout, suspension, role/department change, and password reset.

### Decision
Implement **opaque, cryptographically random 256-bit server-side session tokens** (`crypto.randomBytes(32)`) stored in SQLite `sessions` strictly as SHA-256 hashes (`token_hash`), transmitted via `HttpOnly; SameSite=Strict; Path=/` cookies (`+ Secure` on `:4443`). Reject stateless JWTs.
- Idle timeout: `30 minutes` (`last_seen_at` DB updates throttled at `>= 60s` intervals to prevent SQLite write contention).
- Absolute timeout: `8 hours` (`expires_at`).
- Session validation joins `users` enforcing `s.revoked_at IS NULL AND u.is_active = 1`.
- `POST /api/auth/login` revokes any incoming prior session cookie before creating a new session; `POST /api/auth/logout` revokes `revoked_at` and clears the cookie with matching flags (`HttpOnly; SameSite=Strict; Path=/`).

---

## ADR-005: CSRF Defense, `sessions.csrf_secret` & `ALLOWED_ORIGINS` (Mandatory Issue #5)

### Context
Cookie-based authentication requires defense-in-depth CSRF protection compatible with multi-tab SPA requests, the Vite dev proxy (`http://127.0.0.1:5173 -> http://127.0.0.1:4000`), single-origin HTTP (`:4000`), HTTPS demo (`:4443`), and public login.

### Decision
1. **Per-Session `csrf_secret`:** Store a 256-bit random hex `csrf_secret` column in `sessions`. Derive the client token deterministically per session via `HMAC-SHA256(csrf_secret, session.id)` and verify via `crypto.timingSafeEqual`. Return it on login, `GET /api/auth/session`, and `GET /api/auth/csrf` with `Cache-Control: no-store`—keeping tokens stable across concurrent SPA tabs and rotating only on login/session rotation.
2. **Exact `ALLOWED_ORIGINS` Validation:** Replace hostname-only `127.0.0.1` checks with exact `scheme://host:port` profile allowlists:
   - Dev Vite Proxy: `['http://127.0.0.1:5173', 'http://127.0.0.1:4000']`
   - Single-Origin HTTP: `['http://127.0.0.1:4000']`
   - HTTPS Demo: `['https://127.0.0.1:4443']`
   - Lab Mode: `['http://127.0.0.1:4001', 'http://127.0.0.1:5173']` (or `['http://127.0.0.1:4001']` standalone)
   Parse `Origin` (or `new URL(referer).origin` if `Origin` is absent); reject mismatches or malformed URLs with `403 CSRF_VALIDATION_FAILED`.
3. **Login CSRF Exemption & Compensating Controls:** `POST /api/auth/login` is exempt from `X-CSRF-Token` (no pre-login session exists) and protected by: (1) exact `ALLOWED_ORIGINS` verification when `Origin`/`Referer` is present, (2) strict `Content-Type: application/json`, and (3) strict CORS denial.

---

## ADR-006: Local HTTPS Profile & HSTS Scoping (Mandatory Issue #5)

### Context
Browsers ignore `Secure` cookies over plain HTTP, yet RFC 6797 HSTS (`Strict-Transport-Security`) is scoped by hostname (`127.0.0.1`), not port. Enabling HSTS on `https://127.0.0.1:4443` in a regular browser profile upgrades subsequent `http://127.0.0.1:5173` and `:4000` requests to HTTPS and breaks HTTP dev workflows.

### Decision
1. Disable Helmet HSTS (`hsts: false`) in all plain HTTP profiles (`:5173`, `:4000`, `:4001`).
2. Enable `Secure` cookies and `Strict-Transport-Security: max-age=31536000; includeSubDomains` **only** on the dedicated TLS demonstration script (`npm run start:https` on `https://127.0.0.1:4443`).
3. Execute `:4443` TLS verification strictly inside ephemeral Playwright browser contexts (`ignoreHTTPSErrors: true`) or incognito windows; document browser HSTS cache-clearing (`chrome://net-internals/#hsts`) if a regular browser visits `:4443`.

---

## ADR-007: Vulnerability Laboratory Isolation & Non-Destructive PoCs (Mandatory Issues #2 & #9)

### Context
CampusDesk demonstrates five classic vulnerabilities (`CD-LAB-01`..`CD-LAB-05`) while maintaining absolute containment, non-destructive PoCs, and zero leakage into Secure Mode or `apps/web`.

### Decision
1. **Module & UI Isolation (`lab/vulnerable/`):** Place vulnerable API routes in `lab/vulnerable/routes/` and the `CD-LAB-03` unencoded HTML view (`GET /lab/complaints/:id/view`) strictly in `lab/vulnerable/ui/` on `127.0.0.1:4001`. Core business logic and `apps/web` MUST contain zero `if (labMode)` branches and zero `dangerouslySetInnerHTML`. Secure Mode never imports `lab/vulnerable/` and returns `404` on `/lab/*`.
2. **Strict Startup Gates:** Abort startup unless `HOST === '127.0.0.1'` (exact string check). Lab mode requires BOTH `CAMPUSDESK_LAB_MODE === 'true'` AND `NODE_ENV` in `['development', 'test']` (aborting on `production`, `staging`, or unrecognized values).
3. **Separate DB, Cookie & Secret:** Lab Mode uses `data/campusdesk-lab.db`, cookie `campusdesk_lab_session`, and `CAMPUSDESK_LAB_SECRET`; Secure Mode uses `data/campusdesk-secure.db`, cookie `campusdesk_session`, and `CAMPUSDESK_SECURE_SECRET`.
4. **Bounded SQLi Lab Proof (`CD-LAB-04`):** `GET /lab/api/complaints/search?q=...` executes intentional string interpolation **exclusively via single-statement `db.prepare(sql).all()`** (`db.exec()` strictly forbidden), projecting only non-sensitive summary fields (`id, ticket_ref, subject, status` — no `SELECT *`, no `users`/`sessions` joins) with hard `LIMIT 5`. Proof uses bounded read-only boolean input (`nonexistent' OR '1'='1`). Secure Mode (`INJ-01`) uses `GET /api/complaints?q=...` with Zod validation and parameterized `LIKE ? ESCAPE '\'`.

---

## ADR-008: Exact Dependency Versions & Node.js Runtime Decision (Mandatory Issue #6)

### Context
Workstation inspection in Phase 1A R2 verified Node.js `v24.14.1` (`C:\Program Files\nodejs\node.exe`), npm `11.12.1`, `IsAdmin: False`, and `winget` availability of `OpenJS.NodeJS.24` (`24.22.3`), while `OpenJS.NodeJS.LTS` now resolves to `26.13.1`. Furthermore, `SECURITY_DESIGN.md` vs `API_CONTRACT.md` conflicted on Zod `.strip()` vs `.strict()`.

### Decision
1. **Runtime Baseline:** Proceed on verified **Node.js `v24.14.1`** (`"engines": { "node": ">=24.14.1 <25.0.0" }`) and **npm `11.12.1`** (`npm audit --omit=dev`). Recommend manual elevated upgrade to `24.22.3` (patches 18 CVEs, updates SQLite/Undici) via Administrator PowerShell:
   ```powershell
   winget upgrade --id OpenJS.NodeJS.24
   ```
   *(Do not use `OpenJS.NodeJS.LTS`, which resolves to Node `26.13.1`.)*
2. **Pinned Package Baseline (Phase 2 `package.json`):**
   - `express`: `^5.1.0`
   - `helmet`: `^8.1.0`
   - `zod`: `^3.24.0` (mandating `.strict()` / `z.strictObject()` on **all** mutation schemas; `.strip()` is prohibited so `INPUT-01` reliably returns `400 VALIDATION_ERROR`)
   - `better-sqlite3`: `^13.2.0` (verified `13.2.0` prebuilt `win32-x64.node`)
   - `react` & `react-dom`: `^19.1.0`
   - `vite`: `^6.2.0`
   - `typescript`: `^5.8.0`

---

## ADR-009: Canonical Identifiers — UUIDv4 Keys vs. Department Codes (Mandatory Issue #1)

### Context
`DATA_DICTIONARY.md` specifies UUIDv4 PKs/FKs (`departments.id`, `complaint_categories.id`, `users.id`), whereas draft `API_CONTRACT.md` mixed slug IDs (`"dept-cse"`, `"cat-it-support"`, `"u-fac-002"`) and ambiguous `"UUID / valid department code"` text.

### Decision
Standardize **RFC 4122 UUIDv4 (`z.string().uuid()`)** as the sole canonical identifier across all database primary/foreign keys and API request/response ID fields (`id`, `departmentId`, `categoryId`, `facultyId`, `user.departmentId`, `notification.id`). Keep `departments.code` (`CSE`, `ECE`, `FAC`, `IT`) strictly as a unique uppercase display/seed reference attribute returned in `GET /api/departments` and hydrated DTOs (`department: { id, code, name }`). Malformed UUID path parameters fail uniformly with `400 INVALID_UUID` prior to DB access.

---

## ADR-010: Student Visibility of Comments & Staff-Only Notes (Mandatory Issue #4)

### Context
The Blueprint mandates that internal staff notes (`visibility = 'internal_staff'`) are never disclosed to Students, but draft `API_CONTRACT.md`, notification rules, and `TEST_PLAN.md` lacked enforcement details.

### Decision
1. In `GET /api/complaints/:id`, repository SQL MUST filter `AND visibility = 'student_visible'` whenever `req.user.role === 'student'`.
2. In `POST /api/complaints/:id/comments`, `visibility` defaults to `'student_visible'`; a Student submitting `visibility: 'internal_staff'` receives **`403 FORBIDDEN`** (never silently coerced). Comments on `closed` complaints return `400 INVALID_STATE_TRANSITION`.
3. `internal_staff` notes **never** generate Student notifications (notify counterpart staff only).
4. `complaint_status_history.reason` contains student-safe transition rationales only; internal staff triage notes must use `internal_staff` comments.

---

## ADR-011: Administrator Support-Access Gate & Mandatory Audit Trail (Mandatory Issue #7)

### Context
The Blueprint prohibits routine Administrator access to complaint contents while allowing exceptional support access under separate permission and explicit audit logging. Drafts differed on `?supportAccess`, Admin complaint assignment/closure, and metrics scoping.

### Decision
1. Routine `GET /api/complaints` and `GET /api/complaints/:id` deny `admin` with **`403 FORBIDDEN` (`SUPPORT_ACCESS_REQUIRED`)**.
2. Add `support_access_enabled INTEGER NOT NULL DEFAULT 0 CHECK (support_access_enabled IN (0, 1))` + `CHECK (role = 'admin' OR support_access_enabled = 0)` on `users` (seeded `0` for routine admins).
3. Support-mode reads use dedicated endpoints `GET /api/admin/support/complaints` and `GET /api/admin/support/complaints/:id?reason=...` requiring `role === 'admin' && supportAccessEnabled === true` + Zod-validated `reason` (10–250 chars).
4. Every support-access read (and denial) writes an `audit_events` row (`ADMIN_SUPPORT_COMPLAINT_LISTED`, `ADMIN_SUPPORT_COMPLAINT_VIEWED`, `ADMIN_SUPPORT_ACCESS_DENIED`) with `request_id` and `{ reason, ticketRef }` in `metadata_minimized` inside a fail-closed `BEGIN IMMEDIATE` transaction (never logging complaint bodies; `internal_staff` notes remain excluded).
5. Remove Admin from complaint assignment, closure (`resolved -> closed`), and per-complaint triage (`PATCH /api/complaints/:id`), limiting Admin to directory configuration and aggregate `GET /api/admin/metrics`.

---

## ADR-012: Database Constraints, Transaction Boundaries & Audit Immutability (Mandatory Issue #8)

### Context
Draft schemas used `metadata_json` instead of Blueprint `metadata_minimized`, lacked `ON DELETE` clauses, `CHECK` constraints, `complaint_status_history` indexes, append-only DB triggers, `BEGIN IMMEDIATE` transaction boundaries, `ticket_ref` concurrency handling, and session revocation on Admin user edits.

### Decision
1. Rename `audit_events.metadata_json` -> `metadata_minimized`; add `complaints.resolved_at`, `users.support_access_enabled`, `sessions.csrf_secret`, and `notifications.resource_id` FK (`ON DELETE CASCADE`).
2. Enforce `ON DELETE RESTRICT` on business FKs (`users`, `departments`, `complaint_categories`, `complaints`, `audit_events.actor_user_id`), preserving audit integrity via soft-deactivation (`is_active = 0`).
3. Enforce SQLite `BEFORE UPDATE` and `BEFORE DELETE` `RAISE(ABORT, ...)` triggers on `audit_events` and `complaint_status_history`.
4. Wrap all multi-table mutations (`POST /api/complaints` with atomic `ticket_ref` generation, `/status`, `/assign`, `/comments`, `PATCH /api/admin/users/:id` + bulk session revocation, and support-access reads) in SQLite `BEGIN IMMEDIATE` transactions.
5. Redact unknown emails in `AUTH_LOGIN_FAILED` (`emailSha256Prefix`); enforce fail-closed audit writes for domain mutations/support access and fail-safe denial responses for `401`/`403`/`404`/`429` security rejections.

---

## ADR-013: Cross-Specification Contract, Permission & Test Catalogue Alignment (Mandatory Issue #10)

### Context
Drafts exhibited missing endpoints, conflicting HTTP codes (`400` vs `403` vs `404`), conflicting state transitions, missing response `"meta"` envelopes, and unquantified/incomplete test items.

### Decision
1. Publish complete contracts for all routes (`GET /api/health`, `GET /api/me`, `GET /api/categories`, `GET /api/complaints?q=...`, `PATCH /api/complaints/:id`, `GET/POST/PATCH /api/admin/departments` & `/categories`, `GET /api/admin/metrics`, `GET /api/admin/support/complaints*`, `GET /api/hod/faculty`, `GET/PATCH /api/notifications*`) with uniform `"meta": { "requestId", "timestamp" }` and canonical Error Code Registry. Document self-service password change as Out of Scope for v1.
2. Unify the complaint state machine (`submitted/triaged/reopened -> assigned` atomically via `POST /assign` only; `PATCH /status` rejects `status: 'assigned'`; 7-day reopen via `resolved_at`; removed unimplemented auto-close cron).
3. Enforce deterministic check order (`Tier-1 RBAC 403` -> `Tier-2 Scoped Lookup 404` -> `Tier-3 State/Business 400`).
4. Preserve all 42 Minimum Catalogue IDs in `TEST_PLAN.md`, fix `LAB-04`/`INJ-01`/`AUTH-08`/`AUTH-03`/`AUTHZ-08`/`HEAD-01`/`LAB-03`/`LAB-05`, add `AUTH-09..10`, `AUTHZ-11..13`, `CSRF-03..04`, `HEAD-02`, `AUD-04`, `DB-01..02`, `FUNC-01..08`, `UI-01..03`, document all 9 automated tools + Burp Suite Community protocol, and standardize `evidence/` + `.gitignore` raw output exclusions (`lighthouse-raw/`, `bruno-raw/`, `*.sarif`).

---

## Conflict Resolution Register Summary

| Issue | Conflicting Draft Specs | Authoritative Resolution |
| :--- | :--- | :--- |
| **#1 UUID vs Code** | `DATA_DICTIONARY` UUIDv4 vs `API_CONTRACT` `"dept-cse"` / `"u-fac-002"` | Canonical UUIDv4 (`z.string().uuid()`) everywhere; `departments.code` display-only (`ADR-009`). |
| **#2 SQLi Lab Proof** | `TEST_PLAN` `LAB-04` `"Full table dumped"` vs `LAB_SAFETY`/`AGENTS` | Bounded boolean via `db.prepare()` (`db.exec()` forbidden), non-sensitive projection, `LIMIT 5` (`ADR-007`). |
| **#3 Auth Timing & Lockout** | Missing dummy hash on `is_active=0`/locked; account `429` oracle | Universal dummy async `scrypt`, composite `(ip, email)` `429`, `N >= 30` check (`ADR-003`). |
| **#4 Internal Notes** | `API_CONTRACT` omitted `internal_staff` filtering & `403` | SQL `visibility = 'student_visible'` for students, `403` on student `internal_staff` POST (`ADR-010`). |
| **#5 CSRF & HSTS** | Missing `sessions.csrf_secret`; hostname `127.0.0.1` vs Vite `:5173`; HSTS lockout | `sessions.csrf_secret`, exact `ALLOWED_ORIGINS`, login compensating controls, `hsts: false` in HTTP (`ADR-005`, `ADR-006`). |
| **#6 Dependency Versions** | `node:sqlite` ambiguity; Zod `.strip()` vs `.strict()`; Node `24.14.1` vs `24.22.3` | `better-sqlite3 ^13.2.0` primary, Zod `^3.24.0` `.strict()` only, Node `v24.14.1` verified (`ADR-002`, `ADR-008`). |
| **#7 Admin Support Access** | Ad-hoc `?supportAccess`, Admin `Assign`/`Close` conflict | `users.support_access_enabled`, dedicated `/api/admin/support/complaints*` + reason + audit (`ADR-011`). |
| **#8 DB & Audit** | `metadata_json` vs `metadata_minimized`; missing `ON DELETE`, triggers, `BEGIN IMMEDIATE` | `metadata_minimized`, `ON DELETE RESTRICT`/`CASCADE`, triggers, `BEGIN IMMEDIATE` (`ADR-012`). |
| **#9 Lab Isolation** | `lab/vulnerable-routes` vs `lab/vulnerable`; XSS UI location; shared cookies | `lab/vulnerable/{routes,ui}`, `HOST==='127.0.0.1'`, `NODE_ENV` allowlist, separate cookie/secret (`ADR-007`). |
| **#10 Cross-Doc Parity** | Missing endpoints, `403`/`404`/`400` conflicts, unquantified tests, `.gitignore` raw gaps | Full route/error/state parity, `42+` test IDs, 9-tool CLI runbook, `.gitignore` updated (`ADR-013`). |

---

## Remaining Technical Risks (Accepted / Monitored for Phase 2)

1. **Node.js `24.14.1` vs `24.22.3`:** Workstation remains on `24.14.1` because upgrading `C:\Program Files\nodejs\node.exe` requires Windows Administrator elevation; risk is mitigated by strict loopback binding (`127.0.0.1`) and optional manual elevated upgrade (`winget upgrade --id OpenJS.NodeJS.24`).
2. **Residual SQLite Write Jitter (`AUTH-03`):** Failed logins for existing accounts update telemetry counters while unknown emails do not; mitigated under the localhost academic threat model via universal dummy `scrypt` execution and `(ip, email)` rate limits.
3. **Single-Host (`127.0.0.1`) Multi-Port HSTS & Cookie Scope:** Mitigated by `hsts: false` in HTTP dev, ephemeral contexts for `:4443`, and distinct `campusdesk_session` vs `campusdesk_lab_session` cookie names.
4. **Semgrep Local Custom Rules:** Phase 2 must create `.semgrep/` custom rules banning `dangerouslySetInnerHTML`, `innerHTML`, `eval()`, and SQL template interpolation in `apps/` and `packages/` while scoping lab exceptions strictly to `lab/vulnerable/`.
