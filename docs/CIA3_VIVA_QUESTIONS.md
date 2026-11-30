# CampusDesk — CIA 3 Viva Voce & Presentation Q&A Guide (36 Questions)

**Project:** CampusDesk — Secure University Student Services and Grievance Management System  
**Course:** Web Application Security (CIA 3)

---

### 1. What is Web Application Security?
Web application security is the engineering discipline of protecting web frontends, HTTP APIs, sessions, and databases from unauthorized access, injection, tampering, and abuse by enforcing server-side controls across authentication, authorization, input validation, output encoding, and auditing.

### 2. What is the CIA Triad and how does CampusDesk map to it?
- **Confidentiality:** Student grievances and `internal_staff` notes are restricted via SQL ownership/department predicates (`CD-LAB-01` defense).
- **Integrity:** Ticket assignments, status transitions, and append-only audit logs are protected by RBAC (`CD-LAB-02`), CSRF tokens, `.strict()` Zod schemas, and SQLite `ABORT` triggers.
- **Availability:** `100kb` JSON body limits, SQLite `WAL` + `busy_timeout = 5000`, and login rate limiting (`CD-LAB-05`) prevent basic resource exhaustion and brute-force abuse.

### 3. What is the difference between Authentication and Authorization?
**Authentication** verifies *who* the caller is (CampusDesk checks email + `scrypt` password hash and validates `campusdesk_session`). **Authorization** determines *what* that verified user is permitted to read or mutate (e.g., whether a user is a `hod` in `CSE` or the student who created a specific complaint).

### 4. What is RBAC, and why wasn't pure RBAC enough for CampusDesk?
**Role-Based Access Control (RBAC)** grants capabilities by role (`student`, `faculty`, `hod`, `admin`). Pure RBAC says "students can read complaints," which is insufficient if Student 2 reads Student 1's complaint. CampusDesk therefore combines RBAC with object- and department-level attribute checks (ABAC) inside SQL (`created_by`, `assigned_to`, `department_id`).

### 5. Why can't Administrators routinely read student complaints in CampusDesk?
Under least privilege, administrators manage accounts, departments, categories, and audit logs, so routine `/api/complaints` reads return `403`. Exceptional troubleshooting requires an account with `support_access_enabled = 1` calling `/api/admin/support/complaints/:id` with a mandatory justification reason written fail-closed into `audit_events`.

### 6. What is BOLA / IDOR (`CD-LAB-01`)?
**Broken Object-Level Authorization (BOLA)**, or **Insecure Direct Object Reference (IDOR)** (OWASP API1:2023 / CWE-639), occurs when an endpoint fetches a record by client-supplied ID (`GET /lab/api/complaints/:id`) without checking whether the authenticated caller is authorized for that specific object.

### 7. How did CampusDesk remediate BOLA (`CD-LAB-01`)?
`findScopedComplaintRow` in `apps/api/src/db/complaintRepo.ts` embeds caller scoping directly in the SQL `WHERE` clause (`c.id = ? AND c.created_by = ?` for students; `c.assigned_to = ? AND c.department_id = ?` for faculty; `c.department_id = ?` for HODs) and returns `404 NOT_FOUND` on mismatch so even object existence is hidden.

### 8. What is BFLA (`CD-LAB-02`)?
**Broken Function-Level Authorization (BFLA)** (OWASP API5:2023 / CWE-285) occurs when a privileged administrative or management endpoint (`POST /lab/api/complaints/:id/assign`) checks authentication (`requireLabAuth`) but omits server-side role verification, allowing a student to assign faculty.

### 9. How did CampusDesk remediate BFLA (`CD-LAB-02`)?
`POST /api/complaints/:id/assign` attaches `requireHod` middleware (`403 FORBIDDEN` for non-HODs), validates `{ facultyId }` with `assignComplaintSchema` (`.strict()`), and executes `assignComplaintService` inside a `BEGIN IMMEDIATE` transaction verifying that both the complaint and active faculty belong to the HOD's department.

### 10. Why is hiding a button in React not an authorization control?
Browsers are untrusted clients; any user can bypass the React UI and send direct HTTP requests with `curl`, Bruno, or DevTools `fetch()`. All security checks must execute on the Express server.

### 11. What is Stored Cross-Site Scripting (Stored XSS, `CD-LAB-03`)?
**Stored XSS** (OWASP A03:2021 / CWE-79) occurs when untrusted user input containing HTML/JavaScript is saved in the database and later rendered unescaped into HTML viewed by other users, executing attacker script in the victim's browser origin.

### 12. How was Stored XSS safely demonstrated in the lab without harming anyone?
We submitted a harmless local marker (`<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>`) to `/lab/complaints/:id/view` on `127.0.0.1:4001`, verifying `#xss-marker` in the DOM and `"XSS Executed"` in the console—with zero cookie reads or external callbacks.

### 13. How does the secure CampusDesk app prevent Stored XSS?
1. The API serves strictly `application/json` with `X-Content-Type-Options: nosniff`.
2. React 19 JSX text interpolation (`{complaint.description}`) contextually escapes `<`, `>`, `&`, `"`, and `'` as inert text (zero `dangerouslySetInnerHTML` or `innerHTML` across `apps/web/src/`).
3. Helmet enforces a strict `Content-Security-Policy` (`script-src 'self'; object-src 'none'`).

### 14. Why do we use both React contextual escaping and CSP instead of CSP alone?
CSP is a defense-in-depth browser mitigation, not a substitute for output encoding. Contextual escaping prevents HTML/DOM injection itself (including non-script HTML defacement), while CSP blocks inline script execution if a rendering bug were ever introduced.

### 15. What is SQL Injection (`CD-LAB-04`)?
**SQL Injection** (OWASP A03:2021 / CWE-89) occurs when untrusted input is concatenated directly into a SQL string (`WHERE subject = '${q}'`), allowing input like `NoSuchKeyword12345' OR '1'='1` to alter the boolean structure of the query.

### 16. How did CampusDesk keep the lab SQLi demonstration safe?
`GET /lab/api/complaints/search` uses `better-sqlite3` single-statement `db.prepare().all()` (`db.exec()` is forbidden, preventing stacked `DROP`/`UPDATE` queries), projects only 4 non-sensitive summary columns, and enforces a hard `LIMIT 5`.

### 17. What is parameterized SQL, and how does it prevent SQL injection?
Parameterized queries compile the SQL structure with `?` placeholders first (`c.subject LIKE ? ESCAPE '\\'`) and bind user input separately as literal data values, making it impossible for quotes or SQL keywords to change query syntax. CampusDesk also escapes `%`, `_`, and `\` via `escapeLikePattern` and maps sort columns via static `CASE` clauses.

### 18. What is User Enumeration (`CD-LAB-05`)?
**User Enumeration** (CWE-204) occurs when login responses reveal whether an email exists—for example, the lab returning `"User not found"` vs `"Wrong password"`. Attackers use this to compile valid institutional email lists for credential stuffing or phishing.

### 19. How does CampusDesk mitigate User Enumeration and Login Brute-Force?
`POST /api/auth/login` returns the exact same `401` message (`"Invalid email or password."`) for unknown, wrong-password, and suspended accounts, runs `verifyDummyPassword` (`scrypt`) when no active user matches, and enforces `LoginRateLimiter` (`5` failures per `ip|email` and `20` attempts per `ip` per `60s`, returning `429`).

### 20. Can CampusDesk guarantee strict mathematical constant-time authentication?
No, and we document this honestly: while `verifyDummyPassword` + `crypto.timingSafeEqual` eliminate gross early-return timing leaks, Node.js GC, event-loop scheduling, and SQLite lookups introduce micro-variance. `LoginRateLimiter` bounds online timing probes in practice.

### 21. What is password hashing, and why is encryption wrong for passwords?
Encryption is reversible with a key; if the key leaks, every password is exposed. Password hashing is a one-way cryptographic derivation with a unique per-user random salt so identical passwords produce different hashes and cannot be reversed.

### 22. Why did CampusDesk use `scrypt` (`node:crypto.scrypt`)?
`scrypt` is a memory-hard key derivation function (`N=16384, r=8, p=1, keylen=64`) built into Node.js's native `node:crypto` library, resisting GPU/ASIC brute-force attacks while requiring zero third-party native password packages.

### 23. How are sessions stored and invalidated in CampusDesk?
Login generates a 256-bit opaque token (`generateOpaqueToken256`), sends the raw token only in an `HttpOnly; SameSite=Strict; Path=/` cookie (`campusdesk_session`), and stores only its **SHA-256 hash** in `sessions` (so a DB read cannot hijack active sessions). Sessions expire after 30m idle or 8h absolute, rotate on re-login (preventing session fixation), and set `revoked_at` on logout.

### 24. What is CSRF (Cross-Site Request Forgery), and how does CampusDesk stop it?
**CSRF** (CWE-352) tricks a victim's browser into sending authenticated state-changing requests from a malicious site. CampusDesk enforces three layers: `SameSite=Strict` cookies, strict `Origin`/`Referer` allowlisting, and a per-session HMAC-derived `X-CSRF-Token` header verified with `timingSafeEqual`.

### 25. What is Content Security Policy (CSP)?
**CSP** is an HTTP response header (`Content-Security-Policy`) that instructs the browser which sources of scripts, styles, images, frames, and connections are trusted. CampusDesk sets `default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'`, blocking inline scripts and clickjacking.

### 26. Why did CampusDesk migrate from Zod 3 to Zod `4.6.7` in Phase 2.6?
`npm audit --omit=dev` flagged an advisory in `zod@3.24.2`. Upgrading `@campusdesk/shared` and `@campusdesk/api` to `zod@4.6.7` resolved the advisory (`0` production vulnerabilities) while preserving `.strict()` unknown-key rejection across all mutation schemas.

### 27. What are OWASP, CWE, and CVSS?
- **OWASP:** Open Worldwide Application Security Project (publishes Web Top 10:2021 and API Top 10:2023 risk taxonomies).
- **CWE:** MITRE's Common Weakness Enumeration dictionary of specific software flaw types (e.g., `CWE-89` SQLi).
- **CVSS:** FIRST's Common Vulnerability Scoring System (`0.0–10.0`) quantifying vulnerability severity from Attack Vector, Complexity, Privileges, User Interaction, Scope, and CIA impact.

### 28. Why are CampusDesk's CVSS v3.1 scores in the Medium (`5.3–6.5`) range rather than Critical (`9.8`)?
In professional VAPT, scores must reflect **actual observed exploitability and scope** rather than inflated worst-case assumptions: e.g., `CD-LAB-01` (`6.5`) requires an authenticated student (`PR:L`) and is read-only (`C:H/I:N/A:N`), while `CD-LAB-04` (`5.3`) is bounded to a 4-column summary `SELECT` (`C:L/I:N/A:N`).

### 29. Why build a separate Vulnerable Lab instead of adding an `if (vulnerable)` toggle in `apps/api`?
Mixing `if (labMode)` branches inside production routes risks accidental activation in production and muddies code audits. Isolating all vulnerable code under `lab/vulnerable/` on port `4001` keeps `apps/api` clean and secure by construction.

### 30. How was Lab Isolation enforced and verified?
`loadLabConfig` fails closed unless `CAMPUSDESK_LAB_MODE === 'true'`, `NODE_ENV` is `'development'` or `'test'`, and `HOST === '127.0.0.1'`. It uses `data/campusdesk-lab.db`, `campusdesk_lab_session`, and `CAMPUSDESK_LAB_SECRET`; `/lab/*` returns `404` on `:4000`; and source scans verified zero `lab/` imports in `apps/api` or `apps/web`.

### 31. How are audit logs protected from tampering?
`audit_events` and `complaint_status_history` have SQLite `BEFORE UPDATE` and `BEFORE DELETE` triggers that execute `RAISE(ABORT, ...)`, making both tables append-only at the database engine level (verified in `tests/unit/db-integrity.test.ts`).

### 32. Why does CampusDesk use `BEGIN IMMEDIATE` transactions in SQLite?
`BEGIN IMMEDIATE` acquires a write lock upfront on the WAL database so multi-step operations (updating complaint status, inserting status history, creating notifications, and recording `audit_events` or sequential `CD-YYYY-NNNN` ticket numbers) either commit atomically or roll back completely without partial writes.

### 33. How were the Phase 5 remediations independently verified in Phase 6?
Phase 6 ran a verification-only runner (`tests/security/phase6-independent-verification.ts`) and a Playwright Chromium spec (`tests/e2e/phase6-security-verification.spec.ts`) replaying all five Phase 4 PoCs against both `:4001` and `:4000`/`:5173`, inspecting actual SQLite state, live DOM (`#xss-marker` count = `0`), console logs, headers, session expiry, CSRF, Origin, and `100kb` body limits.

### 34. How do students' comments differ from `internal_staff` notes?
Faculty and HODs can mark a comment `internal_staff` for confidential triage notes. Students are blocked (`403`) from posting `internal_staff` comments, and `hydrateComplaintDetail` filters `internal_staff` comments out of the SQL query when `actor.role === 'student'`.

### 35. What happens if a client sends extra unapproved JSON fields like `"role": "admin"`?
Every mutation schema in `@campusdesk/shared` uses `.strict()`, so unknown keys immediately fail validation with `400 VALIDATION_ERROR` before reaching service or database logic.

### 36. What are the main limitations of CampusDesk today, and how would you scale it?
1. `LoginRateLimiter` is in-memory per process (would move to Redis for multi-node scaling).
2. Complaints are plain-text only with no file attachments (attachments would use object storage + magic-byte validation on a cookieless domain).
3. Local `127.0.0.1` HTTP dev disables `Secure`/HSTS cookies until TLS mode (`npm run start:https` / reverse-proxy HTTPS) is enabled.
4. Adding WebAuthn/Passkey MFA for HOD and Admin roles would further harden privileged accounts.
