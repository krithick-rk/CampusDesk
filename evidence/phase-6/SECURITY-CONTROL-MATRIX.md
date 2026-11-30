# CampusDesk Phase 6: Security Control Matrix

**Assessment Date:** 2026-11-30  
**Scope:** Independent Verification of Secure Application Controls (`127.0.0.1:4000` & `127.0.0.1:5173`)

| Control Domain | Control Requirement | Implementation Reference | Verification Method | Result |
| :--- | :--- | :--- | :--- | :---: |
| **Authentication** | Generic 401 failure across unknown, wrong-pwd, suspended | `apps/api/src/modules/auth/routes.ts` | `P6-CD-LAB-05`, `AUTH-02..04` | **PASS** |
| **Authentication** | Sliding-window rate limit (`5` email+IP / `20` IP per `60s`) | `apps/api/src/middleware/rateLimit.ts` | `P6-CD-LAB-05`, `AUTH-08`, Playwright | **PASS** |
| **Authentication** | Async `scrypt` + dummy hash for unknown/disabled accounts | `apps/api/src/utils/password.ts` | `AUTH-03 / AUTH-04` unit tests | **PASS** |
| **Sessions** | Opaque 256-bit token, SHA-256 hashed in DB, `HttpOnly; SameSite=Strict` | `apps/api/src/config/security.ts`, `tokens.ts` | `P6-CTRL-SESS`, `AUTH-01` | **PASS** |
| **Sessions** | Session rotation on re-login & invalidation on logout | `apps/api/src/modules/auth/routes.ts` | `P6-CTRL-SESS`, `AUTH-05..06` | **PASS** |
| **Sessions** | 30-minute idle & 8-hour absolute expiry | `apps/api/src/middleware/authenticate.ts` | `P6-CTRL-SESS`, `AUTH-09` unit tests | **PASS** |
| **Authorization** | Object-level SQL scoping (`created_by`, `assigned_to`, `department_id`) | `apps/api/src/db/complaintRepo.ts` | `P6-CD-LAB-01`, `AUTHZ-01..07` | **PASS** |
| **Authorization** | Function-level RBAC (`requireHod`, `requireAdmin`, `rejectAdminRoutine`) | `apps/api/src/middleware/authorize.ts` | `P6-CD-LAB-02`, `AUTHZ-08..09` | **PASS** |
| **CSRF & Origin** | Per-session HMAC `X-CSRF-Token` & strict `Origin` allowlist | `apps/api/src/middleware/csrf.ts`, `originAndCors.ts` | `P6-CTRL-CSRF-VAL`, `CSRF-01..02` | **PASS** |
| **Input & Size** | Strict Zod `.strict()` schemas, RFC 4122 UUIDv4, `100kb` body cap | `apps/api/src/middleware/validate.ts`, `bodyAndContentType.ts` | `P6-CTRL-CSRF-VAL`, `INPUT-01..02` | **PASS** |
| **XSS & Headers** | React 19 JSX text encoding, 0 `dangerouslySetInnerHTML`, Helmet CSP | `apps/api/src/middleware/securityHeaders.ts`, `apps/web/src` | `P6-CD-LAB-03`, `P6-CTRL-BROWSER`, Playwright | **PASS** |
| **SQL Injection** | Parameterized `better-sqlite3` queries & `escapeLikePattern` | `apps/api/src/db/*.ts`, `apps/api/src/utils/sql.ts` | `P6-CD-LAB-04`, `INJ-01` | **PASS** |
| **Audit & DB** | Append-only SQLite triggers on `audit_events` & `status_history`, `BEGIN IMMEDIATE` | `apps/api/src/db/connection.ts`, `auditRepo.ts` | `DB-01 / DB-02 / AUD-04` unit tests | **PASS** |
