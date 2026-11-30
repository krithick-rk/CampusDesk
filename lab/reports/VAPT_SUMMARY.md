# CampusDesk Phase 4: Master VAPT Assessment Summary Report

**Document Title:** Master Vulnerability Assessment and Penetration Testing (VAPT) Report  
**Project:** CampusDesk — Secure University Student Services and Grievance Management System  
**Phase:** Phase 4 — Controlled Vulnerability Assessment and Penetration Testing  
**Lead Assessor:** DevSecOps Coordinator / VAPT Analyst  
**Date of Assessment:** 2026-11-30  
**Target Environments:**
- Intentionally Vulnerable Lab: `http://127.0.0.1:4001` (`data/campusdesk-lab.db`)
- Secure CampusDesk Application API: `http://127.0.0.1:4000` (`data/campusdesk-secure.db`)
- Secure CampusDesk Application Frontend: `http://127.0.0.1:5173`

---

## 1. Executive Summary & Assessment Scope

This document presents the finalized findings of the **Phase 4 Controlled Vulnerability Assessment and Penetration Testing (VAPT)** conducted on the CampusDesk application. The primary objectives of this phase were:
1. To rigorously evaluate the five intentionally vulnerable scenarios (`CD-LAB-01` through `CD-LAB-05`) implemented in Phase 3.
2. To determine whether each vulnerability is genuinely exploitable through reproducible, bounded proof-of-concept tests using synthetic identities.
3. To compare the observed behavior against the secure CampusDesk production implementation to verify that corresponding defense controls function effectively.
4. To calculate justified CVSS v3.1 and v4.0 severity scores based on observed reality rather than theoretical inflation.
5. To compile a complete evidentiary record including raw HTTP dossiers, browser DOM captures, and UI screenshots.

### Strict Scope & Safety Boundaries
- **No Remediation:** In accordance with Phase 4 rules, **zero code modifications or patches were applied to the vulnerable lab**. The lab remains intentionally vulnerable for demonstration and grading purposes.
- **Controlled Probing:** All activities adhered strictly to loopback-only targets (`127.0.0.1`), synthetic test fixtures (`@campus.edu`), bounded single-statement SQL queries, harmless XSS DOM markers, and bounded login attempts.
- **Zero Commits / Zero Pushes:** All work has been conducted locally within the workspace without Git state alterations.

---

## 2. Assessment Findings Summary & Severity Rankings

All five reported vulnerability scenarios were independently assessed, confirmed genuinely exploitable in the lab, and confirmed fully mitigated in the secure production application.

| Vuln ID | Vulnerability Name | OWASP Top 10 | CWE | Target Endpoint | Lab Result | Secure Result | Verified CVSS v3.1 | Remediation Priority |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **CD-LAB-01** | Broken Object Level Authorization (BOLA/IDOR) | API1:2023 | CWE-639 | `GET /lab/api/complaints/:id` | **VULNERABLE** | **SECURE (404)** | **6.5 (Medium)** | **P1 (Immediate)** |
| **CD-LAB-02** | Broken Function Level Authorization (BFLA) | API5:2023 | CWE-285 | `POST /lab/api/complaints/:id/assign` | **VULNERABLE** | **SECURE (403)** | **5.4 (Medium)** | **P2 (High)** |
| **CD-LAB-03** | Stored Cross-Site Scripting (XSS) | A03:2021 | CWE-79 | `POST /lab/api/complaints`<br>`GET /lab/complaints/:id/view` | **VULNERABLE** | **SECURE (CSP + Contextual)** | **5.4 (Medium)** | **P2 (High)** |
| **CD-LAB-04** | SQL Injection (SQLi) | A03:2021 | CWE-89 | `GET /lab/api/complaints/search?q=...` | **VULNERABLE** | **SECURE (Parameterized)** | **5.3 (Medium)** | **P1 (Immediate)** |
| **CD-LAB-05** | User Enumeration & Unthrottled Auth | A07:2021 | CWE-204<br>CWE-307 | `POST /lab/api/auth/login` | **VULNERABLE** | **SECURE (Generic 401 + 429)** | **5.3 (Medium)** | **P3 (Standard)** |

*(Note: All CVSS v3.1 scores above were mathematically verified against their vector strings using the FIRST.org CVSS v3.1 specification. Provisional CVSS v4.0 scores were removed during Phase 5 review because full CVSS v4.0 macro/table metric justification was not substantiated.)*

---

## 3. Detailed Vulnerability Analyses

### 3.1 CD-LAB-01: Broken Object Level Authorization (BOLA / IDOR)
- **Target Endpoint:** `GET /lab/api/complaints/:id`
- **Root Cause:** The database query filters solely on complaint primary key `WHERE id = ?` without enforcing `WHERE created_by = ?` or department scoping.
- **Demonstrated PoC:** Authenticated as Student 2 (`student2@campus.edu`), requested Student 1's complaint (`11111111-1111-4111-8111-000000000001`). Received `HTTP 200 OK` exposing creator contact details, subject, and description.
- **Secure Counterpart:** `GET /api/complaints/:id` returns `HTTP 404 NOT_FOUND` because query enforces user ownership.
- **CVSS v3.1:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N` (**6.5 Medium**)
- **Detailed Report:** [`lab/reports/CD-LAB-01-VAPT.md`](./CD-LAB-01-VAPT.md)

### 3.2 CD-LAB-02: Broken Function Level Authorization (BFLA)
- **Target Endpoint:** `POST /lab/api/complaints/:id/assign`
- **Root Cause:** The endpoint checks authentication (`requireLabAuth`) but completely omits role verification.
- **Demonstrated PoC:** Authenticated as Student 1, submitted assignment request assigning unassigned ticket `CD-2026-0003` to Dr. Priya Nair (`faculty1@campus.edu`). Ticket status mutated to `assigned`.
- **Secure Counterpart:** `POST /api/complaints/:id/assign` enforces `requireHod` middleware, returning `HTTP 403 FORBIDDEN`.
- **CVSS v3.1:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:L` (**5.4 Medium**)
- **Detailed Report:** [`lab/reports/CD-LAB-02-VAPT.md`](./CD-LAB-02-VAPT.md)

### 3.3 CD-LAB-03: Stored Cross-Site Scripting (Stored XSS)
- **Target Endpoints:** `POST /lab/api/complaints` and `GET /lab/complaints/:id/view`
- **Root Cause:** Intake accepts raw HTML without sanitization; server-rendered view interpolates description directly into HTML string template without entity encoding; response headers omit `Content-Security-Policy`.
- **Demonstrated PoC:** Submitted `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>`. In browser view, `#xss-marker` was rendered into DOM and console captured script execution.
- **Secure Counterpart:** React 19 JSX native text encoding treats input as inert string; Helmet attaches strict CSP (`script-src 'self'`).
- **CVSS v3.1:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N` (**5.4 Medium**)
- **Detailed Report:** [`lab/reports/CD-LAB-03-VAPT.md`](./CD-LAB-03-VAPT.md)

### 3.4 CD-LAB-04: SQL Injection (SQLi)
- **Target Endpoint:** `GET /lab/api/complaints/search?q=...`
- **Root Cause:** Query string interpolated directly into SQL statement: `WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`.
- **Demonstrated PoC:** Input `NoSuchKeyword12345' OR '1'='1` forced boolean tautology, returning 4 complaint summaries across different departments.
- **Safety Boundary:** Evaluated via single-statement `better-sqlite3` `prepare().all()` with hardcoded summary projection (`id, ticket_ref, subject, status`) and hard `LIMIT 5`.
- **Secure Counterpart:** Secure API uses parameterized query (`LIKE ? ESCAPE '\'`), returning 0 results.
- **CVSS v3.1:** `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` (**5.3 Medium**)
- **Detailed Report:** [`lab/reports/CD-LAB-04-VAPT.md`](./CD-LAB-04-VAPT.md)

### 3.5 CD-LAB-05: User Enumeration & Unthrottled Authentication
- **Target Endpoint:** `POST /lab/api/auth/login`
- **Root Cause:** Distinct error messages returned for non-existent users (`"User not found"`) versus valid users with wrong passwords (`"Wrong password"`); zero rate-limiting logic.
- **Demonstrated PoC:** Probed invalid email vs valid email -> differentiated 401 errors. Sent 6 rapid requests -> all 6 processed with zero `HTTP 429` responses.
- **Secure Counterpart:** Secure API returns uniform `"Invalid email or password."`, runs dummy async `scrypt` hash calculation to prevent timing leaks, and returns `HTTP 429 TOO_MANY_REQUESTS` after 5 failed attempts.
- **CVSS v3.1:** `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` (**5.3 Medium**)
- **Detailed Report:** [`lab/reports/CD-LAB-05-VAPT.md`](./CD-LAB-05-VAPT.md)

---

## 4. Lab Isolation and Boundary Controls Review

The architectural separation between the intentionally vulnerable lab and the secure application was audited and verified:

1. **Explicit Startup Gate (`CAMPUSDESK_LAB_MODE=true`):** Lab server fails closed if this flag is omitted or set to false.
2. **Environment Allowlist (`NODE_ENV in ['development', 'test']`):** Server refuses to boot if `NODE_ENV=production`.
3. **Loopback Binding Verification (`HOST === '127.0.0.1'`):** Server strictly verifies the host string and refuses to bind to `0.0.0.0` or external network adapters.
4. **Database Segregation:** Lab manages `data/campusdesk-lab.db`; secure application manages `data/campusdesk-secure.db`. The databases maintain separate connection pools and handles.
5. **Cookie Separation:** Lab uses cookie `campusdesk_lab_session`; secure mode uses `campusdesk_session`.
6. **Route Tree Segregation:** Secure application does not mount `/lab/*` routes (verified: returns `HTTP 404`).
7. **Secret Key Segregation:** `CAMPUSDESK_LAB_SECRET` is completely distinct from `CAMPUSDESK_SECURE_SECRET`.

---

## 5. Evidence Artifacts & Registry References

| Vuln ID | Raw HTTP Traffic Dossier | Detailed VAPT Report | Visual UI Screenshot |
| :--- | :--- | :--- | :--- |
| **CD-LAB-01** | [`lab/evidence/vapt/CD-LAB-01/raw-traffic.json`](../evidence/vapt/CD-LAB-01/raw-traffic.json) | [`CD-LAB-01-VAPT.md`](./CD-LAB-01-VAPT.md) | [`vapt-01-bola-unauthorized-access.png`](../evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png) |
| **CD-LAB-02** | [`lab/evidence/vapt/CD-LAB-02/raw-traffic.json`](../evidence/vapt/CD-LAB-02/raw-traffic.json) | [`CD-LAB-02-VAPT.md`](./CD-LAB-02-VAPT.md) | [`vapt-02-bfla-student-assignment.png`](../evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png) |
| **CD-LAB-03** | [`lab/evidence/vapt/CD-LAB-03/raw-traffic.json`](../evidence/vapt/CD-LAB-03/raw-traffic.json) | [`CD-LAB-03-VAPT.md`](./CD-LAB-03-VAPT.md) | [`vapt-03-xss-dom-and-console.png`](../evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png) |
| **CD-LAB-04** | [`lab/evidence/vapt/CD-LAB-04/raw-traffic.json`](../evidence/vapt/CD-LAB-04/raw-traffic.json) | [`CD-LAB-04-VAPT.md`](./CD-LAB-04-VAPT.md) | [`vapt-04-sqli-tautology-results.png`](../evidence/vapt/screenshots/vapt-04-sqli-tautology-results.png) |
| **CD-LAB-05** | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json) | [`CD-LAB-05-VAPT.md`](./CD-LAB-05-VAPT.md) | [`vapt-05-auth-user-enum-comparison.png`](../evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png) |

---

## 6. Recommended Remediation Roadmap (Phase 5 Transition)

While no remediation was performed in Phase 4, the following remediation roadmap is recommended for Phase 5 implementation:

1. **Priority 1 (Critical Authorization & Injection Controls):**
   - **CD-LAB-01:** Implement `WHERE c.created_by = ?` database query scoping for student users and department isolation for faculty/HOD.
   - **CD-LAB-04:** Convert all search queries to parameterized prepared statements with wildcard escaping (`%`, `_`).
2. **Priority 2 (Role-Based Access Control & Content Security):**
   - **CD-LAB-02:** Attach `requireHod` middleware to all complaint assignment and triage endpoints.
   - **CD-LAB-03:** Enforce context-aware HTML entity encoding on all server-rendered views and deploy restrictive Helmet CSP headers.
3. **Priority 3 (Authentication Hardening):**
   - **CD-LAB-05:** Standardize authentication failure messages to `"Invalid email or password."`, implement dummy `scrypt` execution for non-existent users, and deploy sliding-window rate limiting.

---

## 7. Change Control and Integrity Affirmation

- **Assessment Only:** Zero vulnerability remediation or code patching occurred during this phase.
- **Git Hygiene:** Zero commits or pushes were executed (`git status` remains on local branch `main` with untracked files).
- **Test Integrity:** All 12 test assertions in the execution register passed with 100% reproducible results against actual HTTP servers.
