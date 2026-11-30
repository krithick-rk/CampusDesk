# CampusDesk Developer & DevSecOps Operating Rules (AGENTS.md)

This document establishes the binding operational and security rules for all human developers and AI assistant agents working on **CampusDesk: Secure University Student Services and Grievance Management System**.

---

## 1. Core Engineering Principles
1. **Inspect Before Modifying**: Inspect existing directory structures, manifests (`package.json`, `tsconfig.json`), and database migrations before writing or modifying code.
2. **Zero Unnecessary Dependencies**: Utilize built-in standard libraries (`node:crypto`) and existing workspace dependencies. Do not install packages without explicit architectural justification.
3. **Strict Separation of Concerns**: Maintain the clear boundary between frontend (`apps/web`), backend API (`apps/api`), shared validation contracts (`packages/shared`), database layer (`database/`), and isolated lab code (`lab/vulnerable/`).
4. **Accessible & Responsive UI**: Deliver mobile-first responsive layouts adhering to WCAG 2.2 AA semantic markup and keyboard navigation.

---

## 2. Secure Coding Standards
1. **Server-Authoritative Enforcement**: Every security check (authentication, function-level RBAC, object-level scoping, input validation) must execute on the server. UI visibility toggles are cosmetic and never considered security controls.
2. **Deny by Default**: Any endpoint or object access is denied unless an explicit rule grants permission.
3. **Database Query Safety**:
   - Every SQL query must use parameterized statements or prepared statements (`better-sqlite3`).
   - Never concatenate untrusted strings into SQL.
   - Database operations must enforce tenant and user ownership within the query (`WHERE created_by = ?` or `WHERE department_id = ?`).
   - Execute `PRAGMA journal_mode = WAL;`, `PRAGMA foreign_keys = ON;`, and `PRAGMA busy_timeout = 5000;` on every database connection.
4. **Cryptographic Hygiene**:
   - Store passwords using async salted `scrypt` (`node:crypto.scrypt`) with constant-time equality comparisons (`timingSafeEqual`). Plaintext passwords must never be logged or persisted.
   - Session identifiers must be cryptographically strong, opaque 256-bit random tokens. Store only their SHA-256 hashes in `sessions` alongside a per-session `csrf_secret`.
   - Hardcoded API keys, tokens, or credentials are strictly prohibited in code, tests, documentation, or chat.
5. **Input Validation**: Validate path parameters (`z.string().uuid()`), query parameters, and request bodies with strict Zod schemas. Reject unknown fields on all mutation routes using `.strict()` / `z.strictObject()`.
6. **Output Encoding & CSP**:
   - Utilize React's native contextual encoding. Never use `dangerouslySetInnerHTML` for user-generated complaint subjects, descriptions, or comments in `apps/web`.
   - Enforce a restrictive Content Security Policy (CSP) and HTTP security headers via Helmet.

---

## 3. Vulnerability Lab Safety Rules (Non-Negotiable)
1. **Strict Isolation**: Vulnerable lab code must reside strictly in `lab/vulnerable/` (`routes/` and `ui/`) and separate route trees. Never sprinkle `if (labMode)` branches throughout core business logic or `apps/web`.
2. **Separate Databases, Cookies & Secrets**: Secure mode uses `data/campusdesk-secure.db`, cookie `campusdesk_session`, and `CAMPUSDESK_SECURE_SECRET`; lab mode uses `data/campusdesk-lab.db`, cookie `campusdesk_lab_session`, and `CAMPUSDESK_LAB_SECRET`. They must never share database files, connection handles, cookies, or session secrets. Both databases preserve the 9-table blueprint schema (`departments`, `users`, `sessions`, `complaint_categories`, `complaints`, `complaint_comments`, `complaint_status_history`, `notifications`, `audit_events`) with synthetic data only.
3. **Loopback Binding Only**: Both secure and lab servers must bind exclusively to `HOST === '127.0.0.1'` (exact string check) and fail closed if configured to bind to `0.0.0.0`, `localhost`, or any public, broadcast, or LAN network interface.
4. **Explicit Startup Gate**: Lab mode requires `CAMPUSDESK_LAB_MODE === 'true'` and `NODE_ENV` in `['development', 'test']`, and must refuse to boot if `NODE_ENV=production` or any unrecognized value.
5. **Harmless Proofs of Concept (`CD-LAB-01..05`)**:
   - `CD-LAB-01` (BOLA/IDOR) and `CD-LAB-02` (BFLA) target only pre-seeded synthetic test identities.
   - `CD-LAB-03` (Stored XSS) renders strictly inside `lab/vulnerable/ui/` (`GET /lab/complaints/:id/view`) using harmless local markers (e.g., `<b id="xss-marker">TEST</b>`); zero cookie exfiltration, external callbacks, or credential harvesting.
   - `CD-LAB-04` (SQLi) uses strictly read-only boolean queries via single-statement `db.prepare()` (`db.exec()` forbidden) returning non-sensitive summary fields with a hard `LIMIT 5`; zero `DROP`, `UPDATE`, `DELETE`, or full-table data dumping.
   - `CD-LAB-05` (Auth abuse / user enumeration) uses non-destructive login probes against synthetic accounts.

---

## 4. Quality Assurance & Testing Standards
1. **Test Before Claiming Success**: Never declare a feature, fix, or security control complete without running automated test verification and inspecting command outputs.
2. **Deterministic Assertions**: Author reproducible test cases with clear assertions.
3. **Triage Integrity**: Report exact observed reality. Never fabricate benchmark metrics, scanner results, passing counts, or CVSS vectors.

---

## 5. Specialist Agent Roles & Boundaries
- **Lead Architect / Coordinator**: Maintains overall repository structure, task coordination, dependency review, and evidence trail.
- **`web-developer-agent`**: Implements React UI, Express 5 API, database repository, and security middleware.
- **`qa-automation-agent`**: Builds Playwright E2E suites, Bruno collections, and accessibility audits.
- **`blackbox-testing-agent`**: Evaluates running targets purely through external HTTP interfaces with **read-only source code access**.
- **`vapt-analyst-agent`**: Conducts authorized security assessments adhering strictly to OWASP Top 10 guidelines and ethical rules of engagement.
