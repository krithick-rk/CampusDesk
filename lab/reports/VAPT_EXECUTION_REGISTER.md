# CampusDesk Phase 4: VAPT Test Execution Register

**Generated:** 2026-11-30T14:39:26.871Z  
**Assessment Lead:** DevSecOps Coordinator / VAPT Analyst Agent  
**Scope:** Authorized Local Lab (`http://127.0.0.1:4001`) & Secure API (`http://127.0.0.1:4000`)  
**Rules of Engagement:** Strict synthetic data, loopback binding only, non-destructive proofs of concept.  

---

## 1. Master Execution Register Table

| Test ID | Vuln ID | Timestamp | Target Endpoint | Synthetic Account | Test Input | Expected Behavior | Actual Behavior | Status | Result | Evidence Reference |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `VAPT-01-LAB` | `CD-LAB-01` | 14:39:26 | `GET /lab/api/complaints/:id` | `student2@campus.edu` | `complaint_id=11111111-1111-4111-811` | Disclose foreign complaint data without objec... | HTTP 200 OK with full grievance narrative and... | `200` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-01/raw-traffic.json`](../evidence/vapt/CD-LAB-01/raw-traffic.json) |
| `VAPT-01-SEC` | `CD-LAB-01` | 14:39:26 | `GET /api/complaints/:id` | `student2@campus.edu` | `complaint_id=11111111-1111-4111-811` | Reject unauthorized object access with 404 NO... | HTTP 404 NOT_FOUND: Complaint not found... | `404` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-01/raw-traffic.json`](../evidence/vapt/CD-LAB-01/raw-traffic.json) |
| `VAPT-02-LAB` | `CD-LAB-02` | 14:39:26 | `POST /lab/api/complaints/:id/assign` | `student1@campus.edu (role: student)` | `{"faculty_id":"d1d2d3d4-3333-4333-8` | Permit faculty assignment without verifying H... | HTTP 200 OK: Ticket mutated to status "assign... | `200` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-02/raw-traffic.json`](../evidence/vapt/CD-LAB-02/raw-traffic.json) |
| `VAPT-02-SEC` | `CD-LAB-02` | 14:39:26 | `POST /api/complaints/:id/assign` | `student1@campus.edu (role: student)` | `{"faculty_id":"d1d2d3d4-3333-4333-8` | Enforce RBAC and return 403 FORBIDDEN... | HTTP 403 FORBIDDEN: Forbidden. Required role:... | `403` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-02/raw-traffic.json`](../evidence/vapt/CD-LAB-02/raw-traffic.json) |
| `VAPT-03-LAB` | `CD-LAB-03` | 14:39:26 | `GET /lab/complaints/:id/view` | `student1@campus.edu` | `<b id="xss-marker" style="color:#ef` | Render stored payload without HTML entity enc... | HTTP 200 OK text/html: Raw DOM marker present... | `200` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-03/raw-traffic.json`](../evidence/vapt/CD-LAB-03/raw-traffic.json) |
| `VAPT-03-SEC` | `CD-LAB-03` | 14:39:26 | `Secure React UI & API Headers` | `N/A` | `<b id="xss-marker" style="color:#ef` | Enforce strict CSP and contextual React text ... | CSP present: default-src 'self'; script-src '... | `200` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-03/raw-traffic.json`](../evidence/vapt/CD-LAB-03/raw-traffic.json) |
| `VAPT-04-LAB` | `CD-LAB-04` | 14:39:26 | `GET /lab/api/complaints/search?q=...` | `Unauthenticated / Public Search` | `q=NoSuchKeyword12345' OR '1'='1` | Alter SQL logic via unparameterized string co... | HTTP 200 OK: Boolean tautology forced extract... | `200` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-04/raw-traffic.json`](../evidence/vapt/CD-LAB-04/raw-traffic.json) |
| `VAPT-04-SEC` | `CD-LAB-04` | 14:39:26 | `GET /api/complaints?q=...` | `student1@campus.edu` | `q=NoSuchKeyword12345' OR '1'='1` | Treat payload as literal search parameter wit... | HTTP 200 OK: 0 records returned (no SQL injec... | `200` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-04/raw-traffic.json`](../evidence/vapt/CD-LAB-04/raw-traffic.json) |
| `VAPT-05-LAB-ENUM` | `CD-LAB-05` | 14:39:26 | `POST /lab/api/auth/login` | `nonexistent vs student1@campus.edu` | `Incorrect credentials probe` | Differentiate between nonexistent accounts an... | HTTP 401: "User not found" vs "Wrong password... | `401` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json) |
| `VAPT-05-LAB-RATE` | `CD-LAB-05` | 14:39:26 | `POST /lab/api/auth/login` | `student1@campus.edu` | `6 rapid consecutive login attempts` | Process all requests without rate-limiting or... | Statuses [401, 401, 401, 401, 401, 401] with ... | `401` | **CONFIRMED_VULNERABLE** | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json) |
| `VAPT-05-SEC-ENUM` | `CD-LAB-05` | 14:39:26 | `POST /api/auth/login` | `nonexistent vs student1@campus.edu` | `Incorrect credentials probe` | Return uniform error message and constant-tim... | HTTP 401: Identical message "Invalid email or... | `401` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json) |
| `VAPT-05-SEC-RATE` | `CD-LAB-05` | 14:39:26 | `POST /api/auth/login` | `student1@campus.edu` | `6 rapid consecutive login attempts` | Trigger rate limiting and return HTTP 429 TOO... | HTTP 429 triggered after threshold exceeded (... | `429` | **CONFIRMED_SECURE** | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json) |

---

## 2. Assessment Summary by Vulnerability

| Vuln ID | Vulnerability Name | OWASP / CWE Classification | Lab Status | Secure Counterpart Status | Assessment Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CD-LAB-01** | Broken Object Level Authorization | OWASP API1:2023 / CWE-639 (BOLA/IDOR) | **VULNERABLE** | **SECURE (404)** | Confirmed genuine vulnerability |
| **CD-LAB-02** | Broken Function Level Authorization | OWASP API5:2023 / CWE-285 (BFLA) | **VULNERABLE** | **SECURE (403)** | Confirmed genuine vulnerability |
| **CD-LAB-03** | Stored Cross-Site Scripting | OWASP A03:2021 / CWE-79 (Stored XSS) | **VULNERABLE** | **SECURE (CSP + Contextual Encoding)** | Confirmed genuine vulnerability |
| **CD-LAB-04** | SQL Injection | OWASP A03:2021 / CWE-89 (SQLi) | **VULNERABLE** | **SECURE (Parameterized)** | Confirmed genuine vulnerability |
| **CD-LAB-05** | User Enumeration & Unthrottled Auth | OWASP A07:2021 / CWE-204 / CWE-307 | **VULNERABLE** | **SECURE (Generic 401 + 429 Rate Limit)** | Confirmed genuine vulnerability |

---

## 3. Discrepancies and Inconclusive Tests
- **Total Tests Executed:** 12
- **Vulnerabilities Confirmed:** 5 / 5
- **Secure Controls Confirmed:** 5 / 5
- **Failed Tests:** 0
- **Inconclusive Tests:** 0
- **Integrity Statement:** All findings were derived from actual live HTTP transactions against running servers. Zero test data or findings were simulated or fabricated.
