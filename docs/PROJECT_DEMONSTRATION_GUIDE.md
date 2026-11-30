# CampusDesk — Faculty Evaluation & Project Demonstration Guide

**Project:** CampusDesk — Secure University Student Services and Grievance Management System  
**Assignment:** CIA 3 — Web Application Security  

> **Safety & Credential Note:** All demonstrations run strictly on local loopback (`127.0.0.1`) using synthetic `@campus.edu` accounts. Secure Mode accounts use the local `CAMPUSDESK_SEED_PASSWORD` configured in `.env` (see `.env.example`), and Lab Mode uses synthetic fixtures seeded via `npm run db:reset:lab`. Never enter real credentials or expose Lab Mode outside `127.0.0.1`.

---

## Pre-Demo Prerequisites
Ensure `.env` exists (copied from `.env.example` with a valid `>=32`-character `CAMPUSDESK_SECURE_SECRET` and policy-compliant `CAMPUSDESK_SEED_PASSWORD`, and `CAMPUSDESK_LAB_MODE=false`).

---

## Seeded User Accounts & Where to Find the Password

All active Secure Mode accounts below share the seed password configured in **`CAMPUSDESK_SEED_PASSWORD`** on **line 21** of your local `.env` file:

| Role | Email | Display Name | Department | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Student** | `student1@campus.edu` | Alex Rivera | CSE | Primary student demo account |
| **Student** | `student2@campus.edu` | Maya Lin | CSE | Second student (cross-student BOLA checks) |
| **Student** | `student3@campus.edu` | Rohan Mehta | ECE | ECE student |
| **Faculty** | `faculty1@campus.edu` | Dr. Priya Nair | CSE | Primary CSE faculty (has assigned tickets) |
| **Faculty** | `faculty2@campus.edu` | Prof. Vikram Rao | ECE | ECE faculty |
| **Faculty** | `faculty3@campus.edu` | Dr. Elena Vance | CSE | Secondary CSE faculty |
| **HOD** | `hod.cse@campus.edu` | Dr. Kavita Sharma | CSE | Can triage & assign CSE complaints |
| **HOD** | `hod.ece@campus.edu` | Dr. Suresh Iyer | ECE | Can triage & assign ECE complaints |
| **Admin** | `admin@campus.edu` | System Administrator | — | Users, departments, categories, audit logs |
| **Admin (Support)** | `admin.support@campus.edu` | Support Administrator | — | Has `support_access_enabled = 1` for audited complaint lookup |
| *Suspended* | `inactive.student@campus.edu` | Jordan Blake | CSE | Disabled account (`is_active = 0`, tests login denial) |

> **Tip:** To change the password for all Secure Mode accounts, update `CAMPUSDESK_SEED_PASSWORD` in `.env` (12+ characters with uppercase, lowercase, digit, and symbol) and run `npm run db:reset:secure`.

---

## Step 1 — Reset & Start the Secure CampusDesk Application
- **Terminal Command:**
  ```powershell
  npm run db:reset:secure
  npm run dev
  ```
- **URLs:**
  - Secure Frontend SPA: `http://127.0.0.1:5173`
  - Secure Express API Health: `http://127.0.0.1:4000/api/health`
- **Synthetic Account Role:** Unauthenticated visitor
- **Expected Screen / Behavior:** Login screen displays the **"Secure Mode"** badge (`Sign in to CampusDesk`). Browser DevTools Network tab shows `Content-Security-Policy`, `X-Content-Type-Options: nosniff`, and `X-Frame-Options: DENY`.
- **Reference:** `evidence/screenshots/01-login-screen.png`, `evidence/security/15-security-headers-verification.md`

---

## Step 2 — Log In as Student
- **URL:** `http://127.0.0.1:5173/login`
- **Synthetic Account:** `student1@campus.edu` (Role: `student`, Password: `<CAMPUSDESK_SEED_PASSWORD>` from `.env`)
- **Expected Screen / Behavior:** Redirects to `/student` (**My Complaints**), listing only grievances created by `student1@campus.edu`. Cookie `campusdesk_session` is set with `HttpOnly` and `SameSite=Strict`.
- **Reference:** `evidence/screenshots/02-student-dashboard.png`, `evidence/remediation/screenshots/rem-09-normal-login-dashboard.png`

---

## Step 3 — Create a New Grievance (Student)
- **URL:** `http://127.0.0.1:5173/complaints/new`
- **Synthetic Account:** `student1@campus.edu` (`student`)
- **Action:** Select Department **Computer Science & Engineering**, Category **IT Support**, Priority **High**, enter a subject and description, and click **Submit Complaint**.
- **Expected Screen / Behavior:** API validates payload via `createComplaintSchema` (`.strict()`) with `X-CSRF-Token`, assigns sequential reference `CD-2026-XXXX` in `submitted` status, notifies the CSE HOD, and opens the complaint detail page.
- **Reference:** `evidence/screenshots/03-student-complaint-submission.png`, `evidence/screenshots/04-student-complaint-details.png`

---

## Step 4 — Log In as HOD & Assign the Complaint
- **URL:** `http://127.0.0.1:5173/login` (after clicking **Sign out**)
- **Synthetic Account:** `hod.cse@campus.edu` (Role: `hod`, Department: `CSE`)
- **Action:** Open the newly submitted CSE grievance from the HOD queue, select an active CSE faculty member (e.g., `faculty1@campus.edu`), and click **Assign Faculty**.
- **Expected Screen / Behavior:** `POST /api/complaints/:id/assign` verifies `requireHod` and same-department membership inside a `BEGIN IMMEDIATE` transaction, transitions status to `assigned`, logs `COMPLAINT_ASSIGNED` in `audit_events`, and notifies both Faculty and Student.
- **Reference:** `evidence/screenshots/07-hod-dashboard.png`, `evidence/screenshots/08-hod-faculty-assignment.png`, `evidence/remediation/screenshots/rem-04-authorized-hod-assignment.png`

---

## Step 5 — Log In as Faculty & Respond to the Assigned Grievance
- **URL:** `http://127.0.0.1:5173/login`
- **Synthetic Account:** `faculty1@campus.edu` (Role: `faculty`, Department: `CSE`)
- **Action:** Open the assigned ticket from `/faculty`:
  1. Post an `internal_staff` note (visible only to Faculty/HOD, hidden from Students).
  2. Post a `student_visible` reply explaining the resolution.
  3. Transition status `assigned -> in_progress -> resolved`.
- **Expected Screen / Behavior:** Status updates to `resolved` with `resolved_at` timestamp; if `student1@campus.edu` logs back in, the public reply is visible while the `internal_staff` note is completely absent from both the API JSON and UI.
- **Reference:** `evidence/screenshots/05-faculty-dashboard.png`, `evidence/screenshots/06-faculty-complaint-response.png`, `evidence/screenshots/17-security-internal-staff-note-isolation.png`

---

## Step 6 — Log In as Administrator & Inspect Governance Controls
- **URL:** `http://127.0.0.1:5173/login`
- **Synthetic Account:** `admin@campus.edu` (Role: `admin`) or `admin.support@campus.edu` (`support_access_enabled = 1`)
- **Action:**
  1. View aggregate system metrics on `/admin`.
  2. Inspect **User Management** and **Security Audit Logs** (`/admin/audit`).
  3. Show that routine `/api/complaints` access is denied (`403`), whereas `admin.support@campus.edu` can perform a read-only support lookup only by supplying a mandatory audited justification reason.
- **Expected Screen / Behavior:** Append-only `audit_events` displays `AUTH_LOGIN_SUCCESS`, `COMPLAINT_ASSIGNED`, `COMPLAINT_STATUS_CHANGED`, and any `ADMIN_SUPPORT_COMPLAINT_VIEWED` records.
- **Reference:** `evidence/screenshots/09-admin-dashboard.png`, `evidence/screenshots/10-admin-user-management.png`, `evidence/screenshots/11-admin-audit-logs.png`

---

## Step 7 — Start the Isolated Vulnerability Lab Separately
- **Terminal Command (in a separate terminal):**
  ```powershell
  npm run db:reset:lab
  $env:CAMPUSDESK_LAB_MODE="true"; $env:NODE_ENV="development"; $env:HOST="127.0.0.1"; npm run dev:lab
  ```
- **URL:** `http://127.0.0.1:4001/lab`
- **Expected Screen / Behavior:** Displays the prominent red **"INTENTIONALLY VULNERABLE SECURITY LAB"** warning banner bound strictly to `127.0.0.1:4001`, using `data/campusdesk-lab.db` and `campusdesk_lab_session`.
- **Reference:** `lab/evidence/screenshots/lab-01-dashboard.png`, `docs/LAB_SAFETY.md`

---

## Step 8 — Safely Demonstrate the Five Lab Vulnerabilities (`CD-LAB-01..05`)
On `http://127.0.0.1:4001/lab`:
1. **`CD-LAB-01` (BOLA):** Switch to **Student 2** (`student2@campus.edu`) and click **Fetch Complaint (BOLA Probe)** for Student 1's UUID -> `200 OK` discloses Student 1's private grievance (`lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png`).
2. **`CD-LAB-02` (BFLA):** Switch to **Student 1** (`student1@campus.edu`) and click **Assign Faculty as Student** -> `200 OK` mutates unassigned ticket to `assigned` (`vapt-02-bfla-student-assignment.png`).
3. **`CD-LAB-03` (Stored XSS):** Submit the pre-filled harmless marker `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>` and open `/lab/complaints/:id/view` -> bold red `#xss-marker` renders in DOM and DevTools Console logs `"XSS Executed"` (`vapt-03-xss-dom-and-console.png`).
4. **`CD-LAB-04` (SQLi):** Click **Execute Search (SQLi Probe)** with `NoSuchKeyword12345' OR '1'='1` -> returns 4 cross-department complaint summaries via boolean tautology (`vapt-04-sqli-tautology-results.png`).
5. **`CD-LAB-05` (User Enum & Auth Abuse):** Test nonexistent email vs `student1@campus.edu` (`"User not found"` vs `"Wrong password"`) and click **Rapid 6x Probe** -> zero `429` responses (`vapt-05-auth-user-enum-comparison.png`).

---

## Step 9 — Show Corresponding Secure Application Behavior (`:5173` / `:4000`)
Switch back to `http://127.0.0.1:5173`:
1. **BOLA Blocked:** Logged in as `student2@campus.edu`, navigate to `/complaints/<student1-complaint-uuid>` -> `404` ("Complaint not found"), zero fields leaked (`evidence/remediation/screenshots/rem-02-cross-student-access-denied.png`).
2. **BFLA Blocked:** Logged in as `student1@campus.edu`, no assignment controls exist and `POST /api/complaints/:id/assign` returns `403 FORBIDDEN` (`rem-03-unauthorized-assignment-denied.png`).
3. **Stored XSS Neutralized:** Submit the exact same `<b id="xss-marker">...</b><script>...</script>` string -> displayed verbatim as plain text; DevTools Elements confirms `0` `#xss-marker` nodes and `0` console logs (`rem-05-stored-xss-safe-rendering.png`).
4. **SQLi Neutralized:** Enter `NoSuchKeyword12345' OR '1'='1` in **Search Subject or Ticket Ref** and click **Apply Filters** -> `Showing 0 complaints` (`rem-06-sqli-literal-search.png`).
5. **Auth Hardened:** Attempt unknown email login -> generic `"Invalid email or password."`; repeat 6 times -> `"Too many attempts. Please wait 60 seconds and try again."` (`rem-07-generic-auth-failure.png`, `rem-08-auth-rate-limit.png`).

---

## Step 10 — Execute Automated Security & Regression Suites
- **Terminal Commands:**
  ```powershell
  npm run typecheck
  npm run test:unit
  npm run test:api
  npm run test:lab
  npm run test:security
  npx playwright test tests/e2e/security-remediation.spec.ts
  npm audit --omit=dev
  ```
- **Expected Output:** All unit (`46`), API (`27`), lab (`8`), security (`5`), and Playwright suites exit with code `0`; `npm audit --omit=dev` reports `found 0 vulnerabilities`.
- **Reference:** `evidence/phase-6/REGRESSION-RESULTS.md`, `docs/CIA3_FINAL_REPORT.md`

---

## Cleanup and Shutdown
1. Stop running servers in both terminals with `Ctrl + C`.
2. Clear the temporary lab environment variable in PowerShell:
   ```powershell
   Remove-Item Env:CAMPUSDESK_LAB_MODE -ErrorAction SilentlyContinue
   ```
3. Optionally restore clean synthetic databases:
   ```powershell
   npm run db:reset:lab
   npm run db:reset:secure
   ```
