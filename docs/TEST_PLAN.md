# CampusDesk — Security Testing & Verification Master Plan

**Document Version:** 1.1  
**Testing Scope:** Localhost Authoritative Verification (`127.0.0.1:5173` Vite Dev, `127.0.0.1:4000` Secure HTTP, `https://127.0.0.1:4443` TLS Demo, `127.0.0.1:4001` Isolated Lab)  
**Tools Employed:** Node.js Test Runner (`v24.14.1`), Playwright (`Chromium 1254/1255`), Bruno CLI (`4.4.0`), Lighthouse (`13.6.0`), Gitleaks (`8.30.1`), Semgrep (`1.187.0`), `npm audit` (`npm 11.12.1`), OWASP ZAP (`2.17.1`), Nuclei (`v3.11.1`), Burp Suite Community (Manual)

---

## 1. Testing Strategy Overview

CampusDesk employs a layered verification pyramid spanning unit/DB tests, REST API authorization suites, browser E2E/accessibility workflows, automated security scanners, manual HTTP tampering, and comparative lab regression proofs:

```mermaid
flowchart TD
    subgraph TestingPyramid["Multi-Layered Verification Architecture"]
        L1["Layer 1: Unit, Crypto & DB Integrity Tests (Node Test Runner)\n- Async scrypt + dummy hash + timingSafeEqual\n- Session token hashing, CSRF HMAC & Zod .strict() boundaries\n- State machine transition matrix & BEGIN IMMEDIATE rollback"]
        L2["Layer 2: API Integration & Authorization Matrix (Bruno CLI + Node)\n- Auth lifecycle, (ip, email) 429 throttling & CSRF Origin allowlist\n- Dual-tier RBAC (403) & SQL ABAC/BOLA (404)\n- Functional workflows across Student, Faculty, HOD, Admin & Notifications"]
        L3["Layer 3: Browser E2E & Accessibility Workflows (Playwright + Lighthouse)\n- Role-based journeys across :5173 / :4000 / :4443\n- Inert XSS rendering, Secure cookies & HSTS in ephemeral TLS context\n- WCAG 2.2 AA keyboard navigation & Lighthouse Accessibility >= 90"]
        L4["Layer 4: Automated Security Scanners & Manual Burp\n- Semgrep (local .semgrep/ rules), Gitleaks (--redact), npm audit (--omit=dev)\n- OWASP ZAP Baseline (passive), Nuclei (-tags headers,misconfig)\n- Burp Suite Community manual tampering on 127.0.0.1"]
        L5["Layer 5: Comparative Lab Regression Suite (LAB-01..09)\n- CD-LAB-01..05 reproduced safely on 127.0.0.1:4001\n- Verified blocked & remediated on 127.0.0.1:4000"]
    end
```

---

## 2. Authoritative Test Catalogue

### 2.1 Authentication & Session (`AUTH-01` to `AUTH-10`)
| Test ID | Objective | Expected Secure Result | Tool / Method |
| :--- | :--- | :--- | :--- |
| `AUTH-01` | Valid account authentication (`POST /api/auth/login`) | `200 OK`, `Set-Cookie: campusdesk_session=...; HttpOnly; SameSite=Strict; Path=/` (+ `Secure` on `:4443`), `Cache-Control: no-store`, `csrfToken`, `meta.requestId`, `AUTH_LOGIN_SUCCESS` audit row. | Node Test / Bruno |
| `AUTH-02` | Invalid password submission | `401 Unauthorized` (`code: "INVALID_CREDENTIALS"`, `message: "Invalid email or password."`), `AUTH_LOGIN_FAILED` audit row. | Node Test / Bruno |
| `AUTH-03` | Non-existent email timing & shape parity | `401 INVALID_CREDENTIALS` identical to `AUTH-02`. Verified by: (1) unit test proving dummy async `scrypt` path runs on missing/disabled accounts, and (2) `N >= 30` interleaved API samples comparing median/p95 latency delta within bounded localhost tolerance (noting residual SQLite write jitter). | Node Test (Unit + API) |
| `AUTH-04` | Suspended account (`is_active = 0`) login attempt | `401 INVALID_CREDENTIALS` identical in JSON shape and dummy `scrypt` execution path to `AUTH-02`/`AUTH-03` (zero suspended-status enumeration). | Node Test / Bruno |
| `AUTH-05` | Session rotation & replacement on login | Sending a pre-existing `campusdesk_session` cookie to `POST /api/auth/login` revokes the old session (`revoked_at` set) and issues a new token. | Node Test / Bruno |
| `AUTH-06` | Session invalidation on logout | `POST /api/auth/logout` enforces `X-CSRF-Token`, sets `revoked_at`, clears cookie (`Max-Age=0; HttpOnly; SameSite=Strict; Path=/`), subsequent calls return `401 UNAUTHENTICATED`. | Node Test / Bruno |
| `AUTH-07` | Revoked / expired / suspended-user session access | Protected route returns `401 UNAUTHENTICATED` for revoked (`revoked_at`), idle (`>30m`), absolute (`>8h`), and admin-suspended (`is_active = 0`) sessions. | Node Test / Bruno |
| `AUTH-08` | Composite failed login throttling (`(ip, email)` & `ip`) | `429 RATE_LIMITED` + `Retry-After` engages after 5 failures/60s per `(ip, normalized_email)` (and 20/60s per `ip`), identically for existing and non-existent emails. | Node Test / Bruno |
| `AUTH-09` | Deterministic idle (`30m`) & absolute (`8h`) timeout | Deterministic clock/unit test verifies `last_seen_at > 30m` and `expires_at > 8h` invalidate session and `last_seen_at` writes throttle at `>= 60s`. | Node Test (Unit) |
| `AUTH-10` | Admin edit revokes target user's active sessions | `PATCH /api/admin/users/:id` changing `isActive: false`, `role`, `departmentId`, or `password` atomically revokes all active sessions for that user. | Node Test / Bruno |

---

### 2.2 Authorization & Data Isolation (`AUTHZ-01` to `AUTHZ-13`)
| Test ID | Objective | Expected Secure Result | Tool / Method |
| :--- | :--- | :--- | :--- |
| `AUTHZ-01` | Student A views Student A's complaint | `200 OK`, complaint details returned (`internal_staff` notes excluded). | Node Test / Bruno |
| `AUTHZ-02` | Student A views Student B's complaint (IDOR / `CD-LAB-01`) | **`404 NOT_FOUND`**, zero complaint data disclosed. | Node Test / Bruno |
| `AUTHZ-03` | Student attempts status change | Student requesting `in_progress`/`triaged`/`resolved` gets **`403 FORBIDDEN`** (Tier-1); Student A requesting `closed` on Student B's complaint gets **`404 NOT_FOUND`** (Tier-2). | Node Test / Bruno |
| `AUTHZ-04` | Faculty views assigned same-dept complaint | `200 OK`, complaint details (including `internal_staff` notes) returned. | Node Test / Bruno |
| `AUTHZ-05` | Faculty views unassigned or cross-dept complaint | **`404 NOT_FOUND`**, out-of-scope ticket hidden. | Node Test / Bruno |
| `AUTHZ-06` | HOD views complaint in own department | `200 OK`, department complaint + `internal_staff` notes returned. | Node Test / Bruno |
| `AUTHZ-07` | HOD views complaint in other department | **`404 NOT_FOUND`**, cross-department access blocked. | Node Test / Bruno |
| `AUTHZ-08` | HOD `POST /api/complaints/:id/assign` boundary checks | Cross-dept complaint or cross-dept `facultyId` -> **`404 NOT_FOUND`**; inactive (`is_active = 0`), non-faculty (`hod`/`student`/`admin`), or `resolved`/`closed` ticket -> **`400 INVALID_STATE_TRANSITION`**. | Node Test / Bruno |
| `AUTHZ-09` | Non-admin attempts user/dept/category provisioning | **`403 FORBIDDEN`** across Student, Faculty, and HOD. | Node Test / Bruno |
| `AUTHZ-10` | Non-admin attempts audit log read | **`403 FORBIDDEN`** across Student, Faculty, and HOD. | Node Test / Bruno |
| `AUTHZ-11` | `internal_staff` note exclusion & notification isolation | Student `GET /api/complaints/:id` excludes all `internal_staff` comments; posting an `internal_staff` note creates zero notifications for the Student. | Node Test / Bruno |
| `AUTHZ-12` | Student attempts to post `internal_staff` comment | `POST /api/complaints/:id/comments` with `visibility: "internal_staff"` returns **`403 FORBIDDEN`**. | Node Test / Bruno |
| `AUTHZ-13` | Administrator routine denial vs audited support access | Routine `GET /api/complaints` & `:id` for Admin -> **`403 SUPPORT_ACCESS_REQUIRED`**. `GET /api/admin/support/complaints/:id?reason=...` succeeds (`200`) **only** when `support_access_enabled = 1` + valid reason (10–250 chars), excluding `internal_staff` notes and logging `ADMIN_SUPPORT_COMPLAINT_VIEWED`. | Node Test / Bruno |

---

### 2.3 Input Validation, Injection, CSRF, Headers & Error Handling
| Test ID | Objective | Expected Secure Result | Tool / Method |
| :--- | :--- | :--- | :--- |
| `INPUT-01` | Unknown/unexpected field in mutation body | **`400 VALIDATION_ERROR`** enforced by Zod `.strict()` across all mutation endpoints. | Node Test / Bruno |
| `INPUT-02` | Boundary, UUID, size & media-type validation | Oversized `description` (`>4000`), short `subject` (`<10`), invalid UUID `:id` (`400 INVALID_UUID`), body `>100KB` (`413 PAYLOAD_TOO_LARGE`), non-JSON `Content-Type` (`415`). | Node Test / Bruno |
| `INJ-01` | SQLi & wildcard test on `GET /api/complaints?q=...` | `?q=' OR '1'='1` and `%`/`_` probes use parameterized `LIKE ? ESCAPE '\'`; treats input literally, respects role scope, zero extra rows. | Node Test / Bruno |
| `XSS-01` | Harmless script/HTML payloads in text fields | Playwright verifies subject, description, comments, and `displayName` render as literal text nodes (zero injected DOM elements) and CSP blocks inline scripts. | Playwright |
| `CSRF-01` | State mutation without/invalid `X-CSRF-Token` | **`403 CSRF_VALIDATION_FAILED`** on missing, malformed, or foreign-session `X-CSRF-Token`. | Node Test / Bruno |
| `CSRF-02` | State mutation with valid `X-CSRF-Token` & `Origin` | `200`/`201` Success on `POST /api/complaints`, `PATCH /api/complaints/:id/status`, etc. | Node Test / Bruno |
| `CSRF-03` | `Origin` / `Referer` allowlist enforcement | Foreign `Origin: https://evil.example` or malformed `Referer` rejected (`403 CSRF_VALIDATION_FAILED`); profile `ALLOWED_ORIGINS` (`:5173`, `:4000`, `:4443`) accepted. | Node Test / Bruno |
| `CSRF-04` | Login CSRF defense (`POST /api/auth/login`) | Rejects foreign `Origin` (`403 CSRF_VALIDATION_FAILED`) and non-JSON `Content-Type` (`415`). | Node Test / Bruno |
| `HEAD-01` | HTTP Security Headers (all 7 headers) | Verifies `Content-Security-Policy` (`default-src 'self'; script-src 'self' ...`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Resource-Policy: same-origin`, and `Strict-Transport-Security` absent (`hsts: false`) on HTTP `:4000`. | curl / ZAP / Nuclei |
| `HEAD-02` | HTTPS Profile (`https://127.0.0.1:4443`) | Ephemeral Playwright context (`ignoreHTTPSErrors: true`) verifies `Secure` cookie flag and `Strict-Transport-Security: max-age=31536000; includeSubDomains`. | Playwright |
| `ERR-01` | Malformed request & unhandled error disclosure | Malformed JSON, invalid UUID, and simulated 500 return safe `{ success: false, error, meta: { requestId, timestamp } }` with zero stack traces or SQL syntax. | Node Test / Bruno |

---

### 2.4 State Machine, DB Integrity, Audit & Functional Workflows
| Test ID | Objective | Expected Secure Result | Tool / Method |
| :--- | :--- | :--- | :--- |
| `FLOW-01` | Illegal complaint status jumps & `/assign` coupling | `400 INVALID_STATE_TRANSITION` on illegal jumps, `status: 'assigned'` on `/status`, `in_progress -> resolved` without reason/comment, or `resolved -> reopened` > 7 days / without reason. | Node Test / Bruno |
| `FLOW-02` | Student reopens & closes resolved complaint | `resolved -> reopened` (within 7 days + reason) and `resolved -> closed` both succeed (`200 OK`), insert `complaint_status_history`, and generate notifications. | Node Test / Bruno |
| `AUD-01` | Complaint creation audited | `audit_events` row exists (`COMPLAINT_CREATED`, `actor_user_id`, `request_id`, `outcome = 'SUCCESS'`). | Node Test / DB check |
| `AUD-02` | Triage, assignment, reassignment & status audited | `COMPLAINT_TRIAGED`, `COMPLAINT_ASSIGNED`, `COMPLAINT_REASSIGNED`, `COMPLAINT_STATUS_CHANGED` recorded with `request_id` correlation. | Node Test / DB check |
| `AUD-03` | Audit logs redact secrets & narrative text | `metadata_minimized` never contains passwords, hashes, session/CSRF tokens, raw unknown login emails, or complaint bodies. | Node Test / DB check |
| `AUD-04` | Append-only audit & history immutability | SQLite `UPDATE` / `DELETE` attempts on `audit_events` and `complaint_status_history` abort via `BEFORE` triggers. | Node Test (DB) |
| `DB-01` | Foreign keys & `ON DELETE RESTRICT` integrity | `PRAGMA foreign_keys = ON` active; deleting referenced user/dept/category fails with `SQLITE_CONSTRAINT_FOREIGNKEY`. | Node Test (DB) |
| `DB-02` | `BEGIN IMMEDIATE` rollback & `ticket_ref` concurrency | Mid-transaction failure rolls back all writes; concurrent `POST /api/complaints` requests generate unique sequential `ticket_ref` values. | Node Test (DB) |
| `FUNC-01` | Student E2E API lifecycle | `GET /api/departments`, `GET /api/categories`, `POST /api/complaints` (`201`), `GET /api/complaints` list, `POST /comments`, `PATCH /status` (`closed`). | Bruno / Playwright |
| `FUNC-02` | Faculty assigned queue & resolution | `GET /api/complaints`, `assigned -> in_progress -> resolved` with resolution rationale, `student_visible` & `internal_staff` comments. | Bruno / Playwright |
| `FUNC-03` | HOD triage, metadata, faculty & metrics | `submitted -> triaged`, `PATCH /api/complaints/:id` priority/category, `GET /api/hod/faculty`, `POST /assign`, `GET /api/hod/metrics`. | Bruno / Playwright |
| `FUNC-04` | Admin user lifecycle & conflict guards | `GET/POST/PATCH /api/admin/users`, `409` duplicate email, `409` self-demotion/self-suspension, `409` faculty with active assignments. | Bruno / Node Test |
| `FUNC-05` | Admin directory CRUD & system metrics | `GET/POST/PATCH /api/admin/departments` & `/categories`, `GET /api/admin/metrics` (aggregate counts only). | Bruno / Node Test |
| `FUNC-06` | Admin audit filter & support-access negative/positive | `GET /api/admin/audit-events` filters (`actorUserId`, `action`, `outcome`, pagination); support-access missing `reason` (`400`) & disabled flag (`403`). | Bruno / Node Test |
| `FUNC-07` | Notifications lifecycle | `GET /api/notifications`, `PATCH /api/notifications/:id/read` (`200`), foreign notification ID returns `404`. | Bruno / Node Test |
| `FUNC-08` | Health & self-profile endpoints | `GET /api/health` (`200`), `GET /api/me` (`200` with hydrated `department`). | Bruno / Node Test |
| `UI-01` | Playwright role journeys | End-to-end UI workflows for Student, Faculty, HOD, and Admin via `:5173`/`:4000`. | Playwright |
| `UI-02` | WCAG 2.2 AA & keyboard accessibility | Keyboard-only navigation, ARIA landmarks/labels, zero critical axe violations, Lighthouse Accessibility score `>= 90`. | Playwright / Lighthouse |
| `UI-03` | Responsive mobile-first viewport verification | Verified layout at mobile (`375x812`) and desktop (`1280x800`) viewports without horizontal overflow. | Playwright |

---

### 2.5 Vulnerability Laboratory Comparative Verification (`LAB-01` to `LAB-09`)
| Test ID | Objective | Lab Mode (`127.0.0.1:4001`) | Secure Mode (`127.0.0.1:4000`) |
| :--- | :--- | :--- | :--- |
| `LAB-01` | `CD-LAB-01` (BOLA / IDOR) | `GET /lab/api/complaints/:id` returns `200 OK` for foreign synthetic ticket. | `GET /api/complaints/:id` returns **`404 NOT_FOUND`**. |
| `LAB-02` | `CD-LAB-02` (BFLA Assignment) | `POST /lab/api/complaints/:id/assign` returns `200 OK` when called by Student. | `POST /api/complaints/:id/assign` returns **`403 FORBIDDEN`**. |
| `LAB-03` | `CD-LAB-03` (Stored XSS) | `GET /lab/complaints/:id/view` (`lab/vulnerable/ui/`) renders unencoded `<b id="xss-marker">TEST</b>` in DOM. | React SPA escapes text literally; CSP blocks inline script execution. |
| `LAB-04` | `CD-LAB-04` (SQLi Read-Only Bounded) | `GET /lab/api/complaints/search?q=nonexistent' OR '1'='1` via single-statement `db.prepare()` (`db.exec()` forbidden) returns bounded `LIMIT 5` non-sensitive summaries (`id, ticket_ref, subject, status`) without full-table dump or `users`/`sessions` fields. | `GET /api/complaints?q=...` treats payload literally via `LIKE ? ESCAPE '\'`, returning **zero extra rows**. |
| `LAB-05` | `CD-LAB-05` (User Enumeration & No Rate Limit) | `POST /lab/api/auth/login` returns differentiated `"User not found"` vs `"Wrong password"` and accepts 6+ rapid failures with zero `429`. | `POST /api/auth/login` returns uniform `401 INVALID_CREDENTIALS`, executes dummy async `scrypt`, and enforces `(ip, email)` `429 RATE_LIMITED`. |
| `LAB-06` | Lab routes disabled in Secure Mode | Lab API/UI active on `:4001`. | **`404 NOT_FOUND`** on all `/lab/*` and `/lab/api/*` routes. |
| `LAB-07` | Non-loopback binding refusal | Process exits non-zero if `HOST !== '127.0.0.1'`. | Process exits non-zero if `HOST !== '127.0.0.1'`. |
| `LAB-08` | Production / invalid `NODE_ENV` rejection | Lab Mode aborts startup if `NODE_ENV=production` or `staging`. | Secure Mode boots normally. |
| `LAB-09` | Database, cookie & secret isolation | Uses `data/campusdesk-lab.db`, `campusdesk_lab_session`, `CAMPUSDESK_LAB_SECRET`; data invisible to Secure Mode. | Uses `data/campusdesk-secure.db`, `campusdesk_session`, `CAMPUSDESK_SECURE_SECRET`; defaults to Secure when flag unset. |

---

## 3. Automated Scanning & Manual Verification Runbook (Phase 2)

> **Pre-Run Seed & Server Sequence:** Run `npm run db:seed:secure` and `npm run db:seed:lab` prior to API/E2E/DAST verification; keep automated tools at low concurrency on loopback only (`127.0.0.1`).

```powershell
# 1. Unit, Crypto, DB Integrity & State Machine Tests (Node.js Test Runner)
# Gate: Exit 0, zero failed tests
npm test -- --test-reporter=spec

# 2. API Authorization & Contract Matrix (Bruno CLI 4.4.0 -> bruno-raw/ ignored by Git)
# Gate: 100% assertions pass across local-secure & local-lab environments
bru run tests/api/bruno --env local-secure --reporter-json bruno-raw/secure-results.json
bru run tests/api/bruno --env local-lab --reporter-json bruno-raw/lab-results.json

# 3. End-to-End Browser, XSS, TLS (:4443) & WCAG Checks (Playwright Chromium)
# Gate: Exit 0 with --workers=1
npx playwright test --workers=1

# 4. Accessibility & Best-Practices Audit (Lighthouse 13.6.0 -> lighthouse-raw/ ignored by Git)
# Gate: Accessibility >= 90, Best Practices >= 90 on http://127.0.0.1:4000
lighthouse http://127.0.0.1:4000 --output=json --output=html --output-path=lighthouse-raw/report --chrome-flags="--headless=new --no-sandbox" --only-categories=accessibility,best-practices

# 5. Static Application Security Testing (Semgrep 1.187.0 -> semgrep-raw/ ignored by Git)
# Gate: Exit 0, zero High/Error findings in apps/ and packages/
semgrep scan --config .semgrep/ --config p/typescript --config p/owasp-top-ten --sarif --output semgrep-raw/semgrep.sarif --error

# 6. Secret & Credential Detection (Gitleaks 8.30.1 -> gitleaks-raw/ ignored by Git)
# Gate: Exit 0, zero leaks across working tree and git history
gitleaks detect --source . --redact --report-format json --report-path gitleaks-raw/detect.json
gitleaks git --redact --report-format json --report-path gitleaks-raw/git.json

# 7. Dependency Vulnerability Audit (npm 11.12.1)
# Gate: Zero High/Critical runtime vulnerabilities
npm audit --omit=dev

# 8. OWASP ZAP 2.17.1 Baseline DAST Scan (Passive/Baseline on http://127.0.0.1:4000 -> zap-raw/)
# Gate: Zero High alerts; all Medium/Low triaged
zap.bat -cmd -autorun tests/dast/zap-baseline.yaml

# 9. Nuclei v3.11.1 Non-Destructive Header & Misconfig Verification (-> nuclei-raw/)
# Gate: Zero High/Critical findings; low rate limit (-rl 5)
nuclei -u http://127.0.0.1:4000 -tags headers,misconfig -rl 5 -c 2 -jsonl -o nuclei-raw/nuclei.jsonl
```

### 3.1 Manual Burp Suite Community Protocol
- **Authorized Scope:** `http://127.0.0.1:4000`, `http://127.0.0.1:4001`, `http://127.0.0.1:5173` ONLY (proxy intercept disabled for all non-loopback hosts).
- **Mandatory Repeater Checks:** Replay BOLA (`AUTHZ-02`), BFLA (`AUTHZ-03`, `AUTHZ-08`), `X-CSRF-Token` tampering (`CSRF-01`), foreign `Origin` spoofing (`CSRF-03`), unknown-field mass assignment (`INPUT-01`), and `CD-LAB-01..05` comparison.
- **Storage Rule:** Save raw `.burp` project files only in `burp-raw/` (excluded by `.gitignore`); export only sanitized HTTP request/response excerpts to `evidence/dast/`.

---

## 4. Evidence Directory Taxonomy & Sanitization Protocol

1. **Committed `evidence/` Layout:**
   - `evidence/unit-api/` — Summarized Node Test Runner & Bruno CLI pass/fail reports
   - `evidence/e2e/` — Playwright E2E, `:4443` TLS cookie/HSTS, and `XSS-01` inertness summaries
   - `evidence/accessibility/` — Sanitized Lighthouse Accessibility/WCAG summaries
   - `evidence/sast/` — Sanitized Semgrep SARIF/summary, Gitleaks (`--redact`) summary, `npm audit --omit=dev` summary
   - `evidence/dast/` — Sanitized ZAP Baseline, Nuclei, and Burp Repeater verification summaries
   - `evidence/lab/` — Sanitized side-by-side `LAB-01..09` proof transcripts
2. **Required Run Metadata:** Every evidence file must record: UTC timestamp, Git commit SHA, tool name & exact version, exact sanitized CLI command, target URL, and observed pass/fail result.
3. **Mandatory Sanitization Rules Before Copying from `*-raw/` to `evidence/`:**
   - Strip all `Cookie`, `Set-Cookie`, `X-CSRF-Token`, session secrets, and password strings (`[REDACTED]`).
   - Replace workstation-specific absolute user paths (`C:\Users\...`) with repository-relative paths.
   - Never commit files containing `raw`, `tmp`, `secret`, `.env`, `.db`, `.sqlite`, `.burp`, or `.zap.session` inside `evidence/` (enforced by `.gitignore`).
