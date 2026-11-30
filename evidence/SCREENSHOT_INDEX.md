# CampusDesk — Application Visual Evidence & Security Proofs Index

> **Project:** CampusDesk — Secure University Student Services and Grievance Management System  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Execution Environment:** Windows 11 x64, Node.js v24.14.1, Playwright 1.58.2, Express 5.2.1, React 19.2.4  
> **Date of Evidence Capture:** November 30, 2026  
> **Target Base URL:** `http://127.0.0.1:5173` (Frontend), `http://127.0.0.1:4000` (API)  
> **Repository:** [https://github.com/krithick-rk/CampusDesk.git](https://github.com/krithick-rk/CampusDesk.git)

---

## 1. Executive Summary & Evidence Overview

This document indexes the genuine, automated visual and technical evidence captured during **Phase 2.5** for the CampusDesk Web Application Security project. All visual artifacts were generated via automated Playwright E2E browser runs (`tests/e2e/capture-evidence.spec.ts`) and direct API security verification scripts (`tests/api/capture-security-evidence.ts`) against the running application and synthetic database fixtures (`data/campusdesk-secure.db`).

- **Total UI Screenshots Captured:** 11 application workflow artifacts
- **Total Security Screenshots Captured:** 4 visual authorization and input-handling proofs
- **Total Technical Security Dossiers:** 3 sanitized HTTP protocol transcripts (`evidence/security/`)
- **Total Dependency Audit Reports:** 1 comprehensive audit analysis (`evidence/dependencies/npm-audit-summary.md`)
- **Synthetic Account Policy:** Strictly `@campus.edu` test identities; zero real student data; zero credential leakage.

---

## 2. Master Evidence Table

| # | Filename | Application Feature / Proof | Route / View | Active Role | CIA 3 Relevance |
|---|---|---|---|---|---|
| **01** | `01-login-screen.png` | Authentication Gateway & Session Bootstrap | `/login` | Anonymous / Unauthenticated | Authentication & Session Security |
| **02** | `02-student-dashboard.png` | Student Grievance Overview & Status Summary | `/` | `student` (`student1@campus.edu`) | Confidentiality & Tenant Scoping |
| **03** | `03-student-complaint-submission.png` | Grievance Intake Form & Strict Input Validation | `/complaints/new` | `student` (`student1@campus.edu`) | Data Integrity & Input Validation |
| **04** | `04-student-complaint-details.png` | Real-time Ticket Tracking & Discussion Thread | `/complaints/:id` | `student` (`student1@campus.edu`) | Confidentiality & Object-Level Access |
| **05** | `05-faculty-dashboard.png` | Faculty Assigned Queue & Resolution Worklist | `/` | `faculty` (`faculty1@campus.edu`) | Role-Based Access Control (RBAC) |
| **06** | `06-faculty-complaint-response.png` | Dual-Visibility Response & Status Transitions | `/complaints/:id` | `faculty` (`faculty1@campus.edu`) | Confidentiality & Need-to-Know |
| **07** | `07-hod-dashboard.png` | Departmental Oversight & Workload Queue | `/` | `hod` (`hod.cse@campus.edu`) | Department Scoping & Workload Governance |
| **08** | `08-hod-faculty-assignment.png` | Academic Triage & Faculty Officer Assignment | `/complaints/:id` | `hod` (`hod.cse@campus.edu`) | Integrity & Authorization (BFLA Protection) |
| **09** | `09-admin-dashboard.png` | System Administration & Operational Metrics | `/admin` | `admin` (`admin@campus.edu`) | System Governance & Availability |
| **10** | `10-admin-user-management.png` | User Provisioning & Account Governance | `/admin` (`#users`) | `admin` (`admin@campus.edu`) | Authentication Management & RBAC |
| **11** | `11-admin-audit-logs.png` | Immutable Security Audit Trail | `/admin` (`#audit`) | `admin` (`admin@campus.edu`) | Auditability & Non-Repudiation |
| **12** | `12-security-bola-cross-student-denied.png` | BOLA/IDOR Direct Object Access Rejection | `/complaints/:other-id` | `student` (`student2@campus.edu`) | Object-Level Authorization (BOLA Prevention) |
| **13** | `13-security-cross-department-denied.png` | Cross-Department Access Rejection | `/complaints/:cse-id` | `hod` (`hod.ece@campus.edu`) | Horizontal Privilege Separation |
| **14** | `14-security-csrf-rejection.md` | Double-Submit CSRF Mutation Defense (HTTP 403) | `POST /api/v1/complaints` | `student` (Authenticated API) | CSRF Protection & Request Integrity |
| **15** | `15-security-headers-verification.md` | Defense-in-Depth HTTP Security Headers | `GET /api/v1/auth/csrf` | Anonymous HTTP Client | Browser Exploit Mitigation & Clickjacking |
| **16** | `16-security-xss-safe-rendering.png` | Contextual Output Encoding (Zero DOM Injection) | `/complaints/:id` | `student` (`student1@campus.edu`) | Stored XSS Mitigation |
| **17** | `17-security-internal-staff-note-isolation.png` | Information Barrier (Student View of Staff Notes)| `/complaints/:id` | `student` (`student1@campus.edu`) | Information Disclosure & Confidentiality |
| **18** | `18-security-session-logout-invalidation.md` | Server-Side Cryptographic Session Invalidation | `POST /api/v1/auth/logout` | `student` (Terminated Session) | Session Hijacking & Fixation Defense |

---

## 3. Detailed Screenshot Evidence Cards

### Artifact 01: Login Screen
- **File:** [01-login-screen.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/01-login-screen.png)
- **Feature Demonstrated:** Secure authentication gateway displaying clean institutional login interface with email, password inputs, semantic labels, and focus indicators.
- **Route:** `/login`
- **Role:** Anonymous / Public
- **Test ID:** `E2E-CAP-01`
- **Expected vs Actual Behavior:**
  - *Expected:* Displays responsive, accessible WCAG 2.2 AA compliant login form. Rejects unauthenticated access to protected routes by redirecting to `/login`.
  - *Actual:* Rendered cleanly with semantic `<form>`, password input masking, CSRF token fetch on mount, and zero hardcoded credentials displayed.
- **CIA 3 Relevance:** **Authentication & Access Control.** Serves as the primary entry point enforcing salted `scrypt` authentication and secure cookie session issuance.

---

### Artifact 02: Student Dashboard
- **File:** [02-student-dashboard.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/02-student-dashboard.png)
- **Feature Demonstrated:** Student personal grievance management console showing filtered tickets owned exclusively by `student1@campus.edu`.
- **Route:** `/` (`StudentDashboardPage`)
- **Role:** `student` (Student One)
- **Test ID:** `E2E-CAP-02`
- **Expected vs Actual Behavior:**
  - *Expected:* Shows count metrics, recent complaint table, status badges (`Submitted`, `In Progress`, `Resolved`), and submit new complaint action. No records belonging to other students appear.
  - *Actual:* Query executed with server-side `WHERE created_by = ?`. Only student1 complaints are returned and displayed.
- **CIA 3 Relevance:** **Confidentiality & Tenant Isolation.** Validates that students cannot view grievances submitted by their peers, preventing peer snooping and reputational harm.

---

### Artifact 03: Student Complaint Submission Form
- **File:** [03-student-complaint-submission.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/03-student-complaint-submission.png)
- **Feature Demonstrated:** Grievance intake form with client and server schema validation, department selection, grievance category dropdown, priority selection, subject, and detailed description.
- **Route:** `/complaints/new`
- **Role:** `student` (Student One)
- **Test ID:** `E2E-CAP-03`
- **Expected vs Actual Behavior:**
  - *Expected:* Validates input length (subject 5–150 chars, description 10–2000 chars), prevents submission with empty fields, and signs request with double-submit CSRF cookie.
  - *Actual:* Form fields filled cleanly (`Lab A Workstation Kernel Panic`), validated against Zod `createComplaintSchema`, and submitted via authenticated `POST /api/v1/complaints`.
- **CIA 3 Relevance:** **Data Integrity & Input Validation.** Enforces strict schema contracts, rejects malformed payloads, and prepares structured grievances for triage.

---

### Artifact 04: Student Complaint Details & Tracking
- **File:** [04-student-complaint-details.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/04-student-complaint-details.png)
- **Feature Demonstrated:** Full grievance lifecycle view featuring immutable ticket reference (`CSE-2026-XXXXX`), status badge, category, submission timestamp, description, and audit event timeline.
- **Route:** `/complaints/:id`
- **Role:** `student` (Student One)
- **Test ID:** `E2E-CAP-04`
- **Expected vs Actual Behavior:**
  - *Expected:* Displays authorized grievance details, public comments, and status history while concealing administrative assignment controls and internal notes.
  - *Actual:* Rendered ticket details, lifecycle stepper, and public comment thread. Administrative triage and faculty assignment panels are completely omitted from the student DOM.
- **CIA 3 Relevance:** **Confidentiality & Principle of Least Privilege.** Students are restricted to viewing public progress updates without access to internal faculty workflows.

---

### Artifact 05: Faculty Dashboard
- **File:** [05-faculty-dashboard.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/05-faculty-dashboard.png)
- **Feature Demonstrated:** Faculty investigation console displaying the "Faculty Assigned Queue" — grievances specifically assigned to `faculty1@campus.edu` by the HOD.
- **Route:** `/` (`FacultyDashboardPage`)
- **Role:** `faculty` (Dr. Priya Nair — Computer Science and Engineering)
- **Test ID:** `E2E-CAP-05`
- **Expected vs Actual Behavior:**
  - *Expected:* Displays complaints where `assigned_to = ?` OR unassigned grievances in the faculty's home department.
  - *Actual:* Displayed assigned grievance queue with ticket references, priority badges, assigned status, and action buttons to investigate and update resolution state.
- **CIA 3 Relevance:** **Role-Based Access Control (RBAC).** Enforces departmental and assignment scoping so faculty members manage only grievances within their authorized operational mandate.

---

### Artifact 06: Faculty Complaint Response & Dual-Visibility Comments
- **File:** [06-faculty-complaint-response.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/06-faculty-complaint-response.png)
- **Feature Demonstrated:** Faculty investigation workspace featuring dual-visibility comment composer (`student_visible` vs `internal_staff`) and status transition controls (`In Progress` -> `Resolved`).
- **Route:** `/complaints/:id`
- **Role:** `faculty` (Dr. Priya Nair)
- **Test ID:** `E2E-CAP-06`
- **Expected vs Actual Behavior:**
  - *Expected:* Faculty can add internal staff investigation notes (confidential to staff/HOD/admin) and separate student-facing progress announcements, and trigger status updates.
  - *Actual:* Demonstrates successful posting of both an internal diagnostic note (`Hardware vendor contacted...`) and a student-visible update (`Diagnostic complete...`), with status transitioned to `IN_PROGRESS`.
- **CIA 3 Relevance:** **Confidentiality & Integrity.** Implements mandatory information barriers between internal staff communications and student-visible grievance records.

---

### Artifact 07: Head of Department (HOD) Dashboard
- **File:** [07-hod-dashboard.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/07-hod-dashboard.png)
- **Feature Demonstrated:** Departmental grievance governance console ("Department Oversight Queue") showing all submitted, triaged, assigned, and escalated grievances across Computer Science and Engineering.
- **Route:** `/` (`HodDashboardPage`)
- **Role:** `hod` (Prof. Alan Turing — HOD CSE)
- **Test ID:** `E2E-CAP-07`
- **Expected vs Actual Behavior:**
  - *Expected:* Aggregates all CSE department grievances, displays triage alerts, unassigned complaint badges, and resolution velocity metrics.
  - *Actual:* Rendered comprehensive CSE queue with multi-filter controls (status, priority, category) and direct triage links.
- **CIA 3 Relevance:** **Operational Availability & Governance.** Provides department leadership with oversight of grievance resolution timelines while strictly isolating cross-departmental records.

---

### Artifact 08: HOD Faculty Assignment & Triage Panel
- **File:** [08-hod-faculty-assignment.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/08-hod-faculty-assignment.png)
- **Feature Demonstrated:** Dedicated HOD assignment panel permitting department heads to designate responsible faculty officers, adjust priority, or re-route grievances.
- **Route:** `/complaints/:id`
- **Role:** `hod` (Prof. Alan Turing)
- **Test ID:** `E2E-CAP-08`
- **Expected vs Actual Behavior:**
  - *Expected:* HOD can select faculty officers belonging strictly to the complaint's department and transition ticket status from `SUBMITTED` to `ASSIGNED`.
  - *Actual:* Faculty dropdown displays CSE faculty (`Dr. Priya Nair`, `Dr. Elena Vance`). Selecting Dr. Nair and clicking "Assign Faculty" records an immutable transition in `complaint_status_history`.
- **CIA 3 Relevance:** **Authorization & BFLA Defense.** Restricts assignment privileges strictly to HODs and administrators; student or standard faculty attempts to assign tickets fail with HTTP 403 `FORBIDDEN`.

---

### Artifact 09: System Administrator Dashboard
- **File:** [09-admin-dashboard.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/09-admin-dashboard.png)
- **Feature Demonstrated:** Institutional administrative overview console displaying global system metrics: total active users, department counts, grievance category distribution, and resolution ratios.
- **Route:** `/admin` (`AdminDashboardPage`)
- **Role:** `admin` (System Administrator)
- **Test ID:** `E2E-CAP-09`
- **Expected vs Actual Behavior:**
  - *Expected:* Displays aggregated system metrics without exposing private grievance narratives directly (support access requires explicit audit logging).
  - *Actual:* Loaded metrics cards (Total Complaints, Open Triage, Active Users, System Health) and tab navigation for Users, Directories, Audit Logs, and Audited Support Access.
- **CIA 3 Relevance:** **Confidentiality & Separation of Duties.** Enforces strict separation between infrastructure governance and grievance inspection. Admins cannot browse complaints without logging an audited justification.

---

### Artifact 10: Administrator User Management & Provisioning
- **File:** [10-admin-user-management.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/10-admin-user-management.png)
- **Feature Demonstrated:** User lifecycle and role governance console permitting administrators to provision new accounts, adjust roles, assign departments, and deactivate compromised credentials.
- **Route:** `/admin` (Tab: `Users Management`)
- **Role:** `admin` (System Administrator)
- **Test ID:** `E2E-CAP-10`
- **Expected vs Actual Behavior:**
  - *Expected:* Lists all user accounts with pagination, role badges, department affiliations, status toggles (`Active` / `Inactive`), and secure account creation form.
  - *Actual:* Displayed user roster (`student1`, `faculty1`, `hod.cse`, `admin`), department mapping, and secure account creation form enforcing 12+ char password complexity.
- **CIA 3 Relevance:** **Authentication Governance & Account Integrity.** Enforces centralized identity management, account deactivation capabilities, and least-privilege role provisioning.

---

### Artifact 11: Immutable Security Audit Logs
- **File:** [11-admin-audit-logs.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/11-admin-audit-logs.png)
- **Feature Demonstrated:** Immutable append-only audit trail displaying chronological security events: authentication attempts, role modifications, grievance submissions, and status changes.
- **Route:** `/admin` (Tab: `Security Audit Logs`)
- **Role:** `admin` (System Administrator)
- **Test ID:** `E2E-CAP-11`
- **Expected vs Actual Behavior:**
  - *Expected:* Displays timestamped, actor-correlated audit records containing event type (`AUTH_LOGIN_SUCCESS`, `COMPLAINT_CREATED`, `COMPLAINT_ASSIGNED`), target entity ID, IP address, and outcome (`SUCCESS`/`FAILURE`).
  - *Actual:* Rendered data table of immutable records populated during test execution, demonstrating non-repudiation and forensic traceability.
- **CIA 3 Relevance:** **Auditability & Non-Repudiation.** Guarantees all privileged security transitions and user activities are permanently logged and forensically inspectable.

---

### Artifact 12: BOLA / IDOR Cross-Student Access Rejection
- **File:** [12-security-bola-cross-student-denied.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/12-security-bola-cross-student-denied.png)
- **Feature Demonstrated:** Broken Object Level Authorization (OWASP API1:2023 / BOLA) mitigation. Student 2 (`student2@campus.edu`) directly navigates to the private grievance URL belonging to Student 1 (`/complaints/:student1-id`).
- **Route:** `/complaints/11111111-1111-4111-8111-000000000001`
- **Role:** `student` (`student2@campus.edu`)
- **Test ID:** `SEC-BOLA-01`
- **Expected vs Actual Behavior:**
  - *Expected:* The server enforces object ownership in SQL (`WHERE id = ? AND created_by = ?`) and returns HTTP 404 `NOT_FOUND` to prevent resource enumeration. UI displays standard "Complaint Not Found" error banner.
  - *Actual:* Observed clean 404 banner: *"Complaint not found or you lack permission to view it."* Zero grievance metadata, title, or comments are leaked to Student 2.
- **CIA 3 Relevance:** **Confidentiality & Object-Level Authorization.** Defeats IDOR/BOLA attacks by denying cross-student resource access and refusing to leak the existence of unauthorized UUIDs.

---

### Artifact 13: Cross-Department Access Rejection
- **File:** [13-security-cross-department-denied.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/13-security-cross-department-denied.png)
- **Feature Demonstrated:** Departmental boundary enforcement. The Head of Electronics and Communication Engineering (`hod.ece@campus.edu`) navigates directly to a Computer Science complaint.
- **Route:** `/complaints/:cse-complaint-id`
- **Role:** `hod` (`hod.ece@campus.edu`)
- **Test ID:** `SEC-HORIZ-01`
- **Expected vs Actual Behavior:**
  - *Expected:* Backend query checks `department_id = ?` matching the HOD's department, failing with HTTP 404 `NOT_FOUND` for out-of-scope grievances.
  - *Actual:* ECE HOD is presented with a 404 Not Found error state. Zero CSE grievance records or student names are disclosed.
- **CIA 3 Relevance:** **Confidentiality & Horizontal Privilege Separation.** Protects inter-departmental privacy and institutional isolation across academic faculties.

---

### Artifact 14: CSRF Mutation Protection (Technical Dossier)
- **File:** [14-security-csrf-rejection.md](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/security/14-security-csrf-rejection.md)
- **Feature Demonstrated:** Double-submit cookie CSRF defense. An authenticated session cookie attempts a mutation (`POST /api/v1/complaints`) with a missing or mismatched `X-CSRF-Token` header.
- **Route:** `POST /api/v1/complaints`
- **Role:** Authenticated `student` session
- **Test ID:** `SEC-CSRF-01`
- **Expected vs Actual Behavior:**
  - *Expected:* The CSRF middleware verifies constant-time HMAC equality between `campusdesk_csrf` cookie and `X-CSRF-Token` request header. Rejects missing token with HTTP 403 `CSRF_VALIDATION_FAILED`.
  - *Actual:* Returns HTTP 403: `{"success":false,"error":{"code":"CSRF_VALIDATION_FAILED","message":"Invalid or missing CSRF token in request headers."}}`.
- **CIA 3 Relevance:** **Integrity & Cross-Site Request Forgery Defense.** Prevents malicious third-party origins from tricking authenticated browsers into executing unauthorized grievance mutations.

---

### Artifact 15: HTTP Security Headers Verification (Technical Dossier)
- **File:** [15-security-headers-verification.md](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/security/15-security-headers-verification.md)
- **Feature Demonstrated:** Server-authoritative HTTP security header enforcement via Helmet middleware across all API responses.
- **Route:** `GET /api/v1/auth/csrf`
- **Role:** Anonymous / Any HTTP client
- **Test ID:** `SEC-HDR-01`
- **Expected vs Actual Behavior:**
  - *Expected:* Enforces restrictive Content-Security-Policy (CSP), Strict-Transport-Security (HSTS), X-Content-Type-Options (`nosniff`), X-Frame-Options (`DENY`), and Referrer-Policy (`strict-origin-when-cross-origin`).
  - *Actual:* Verified all 5 critical security headers are actively emitted with exact expected directives.
- **CIA 3 Relevance:** **Confidentiality, Integrity, & Browser Defense.** Mitigates clickjacking, MIME-sniffing exploits, protocol downgrade attacks, and referrer token leakage.

---

### Artifact 16: Contextual Output Encoding (Zero Stored XSS Injection)
- **File:** [16-security-xss-safe-rendering.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/16-security-xss-safe-rendering.png)
- **Feature Demonstrated:** Contextual output encoding defending against Stored Cross-Site Scripting (XSS). A student submits a complaint containing an active HTML/JavaScript injection payload: `<b id="xss-marker">DOM_XSS_SAFE</b><script>alert("XSS")</script>`.
- **Route:** `/complaints/:id`
- **Role:** `student` (Student One)
- **Test ID:** `SEC-XSS-01`
- **Expected vs Actual Behavior:**
  - *Expected:* React's JSX virtual DOM automatically contextualizes and escapes untrusted strings. The payload must render strictly as plaintext. `#xss-marker` must NOT exist as an HTML element in the DOM; `<script>` must NOT execute.
  - *Actual:* Automated Playwright assertion `expect(await page.locator('#xss-marker').count()).toBe(0)` passed. The payload string is visible as literal plain text on screen with zero DOM injection.
- **CIA 3 Relevance:** **Integrity & Stored XSS Mitigation.** Prevents malicious grievance descriptions or comments from executing arbitrary JavaScript in administrator, faculty, or student sessions.

---

### Artifact 17: Information Barrier (Staff Comment Isolation)
- **File:** [17-security-internal-staff-note-isolation.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/screenshots/17-security-internal-staff-note-isolation.png)
- **Feature Demonstrated:** Server-side comment visibility filtering. When a faculty officer posts an `internal_staff` note alongside a `student_visible` update, the student's view strictly excludes the internal note.
- **Route:** `/complaints/:id`
- **Role:** `student` (Student One)
- **Test ID:** `SEC-COMM-01`
- **Expected vs Actual Behavior:**
  - *Expected:* When requested by a student, `complaint_comments` query enforces `AND visibility = 'student_visible'`, completely omitting internal staff deliberations from the API response and DOM.
  - *Actual:* Student view displays the public comment (`Diagnostic complete: RAM module fault identified...`) while the internal staff note (`Hardware vendor contacted...`) count in the student DOM is exactly 0.
- **CIA 3 Relevance:** **Confidentiality & Information Disclosure Prevention.** Protects internal staff discussions, vendor communications, and disciplinary notes from leaking to students.

---

### Artifact 18: Server-Side Cryptographic Session Invalidation
- **File:** [18-security-session-logout-invalidation.md](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/evidence/security/18-security-session-logout-invalidation.md)
- **Feature Demonstrated:** Complete server-side session revocation upon logout. A client performs `POST /api/v1/auth/logout` and subsequent requests reuse the previous cookie.
- **Route:** `POST /api/v1/auth/logout` followed by `GET /api/v1/auth/me`
- **Role:** Authenticated session transitioning to Revoked
- **Test ID:** `SEC-SESS-01`
- **Expected vs Actual Behavior:**
  - *Expected:* Server marks session record `revoked_at = CURRENT_TIMESTAMP` in `sessions` table and clears the cookie. Subsequent requests with the old cookie header fail with HTTP 401 `UNAUTHENTICATED`.
  - *Actual:* Verified DB session row is stamped with `revoked_at`. Subsequent call with old session cookie returns HTTP 401: `{"code":"UNAUTHENTICATED","message":"Session has been revoked or expired."}`.
- **CIA 3 Relevance:** **Authentication & Session Lifecycle Security.** Defeats session reuse, fixation, and token persistence after user sign-out.

---

## 4. Git Tracking & Evidence Preservation Policy

In accordance with CampusDesk DevSecOps repository guidelines:
- **Tracked Artifacts:** PNG screenshots (`evidence/screenshots/*.png`), Markdown indexes, and technical dossiers (`evidence/**/*.md`) are explicitly whitelisted and tracked in Git.
- **Excluded Artifacts:** Database binaries (`*.db`, `*.sqlite`), runtime logs (`*.log`), and temporary files remain strictly gitignored under `.gitignore` rules:
  ```gitignore
  evidence/**
  !evidence/
  !evidence/**/
  !evidence/**/*.png
  !evidence/**/*.md
  ```
- **Integrity Guarantee:** Every artifact listed above is reproducibly generated through deterministic automated test scripts with zero mockups or manual image manipulation.
