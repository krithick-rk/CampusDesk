# CampusDesk — Master Consolidated Evidence Index

**Project:** CampusDesk — Secure University Student Services and Grievance Management System  
**Assignment:** CIA 3 — Web Application Security  
**Verification Status:** Every repository-relative path in this index has been verified on disk; zero original proof artifacts were altered or overwritten.

---

## 1. Phase 2.5 & Phase 2.6 — Secure Application UI, Security & Dependency Evidence

| Repository-Relative Path | Description | Related Control / Vulnerability | Phase |
| :--- | :--- | :--- | :---: |
| `evidence/SCREENSHOT_INDEX.md` | Phase 2.5 screenshot and security dossier catalogue | Functional UI & Baseline Security | 2.5 |
| `evidence/screenshots/01-login-screen.png` | Secure Mode institutional login screen | Authentication UI | 2.5 |
| `evidence/screenshots/02-student-dashboard.png` | Student complaint dashboard (`student1@campus.edu`) | Role-Scoped Listing | 2.5 |
| `evidence/screenshots/03-student-complaint-submission.png` | Student new grievance submission form | Zod Input Validation | 2.5 |
| `evidence/screenshots/04-student-complaint-details.png` | Student complaint tracking and timeline view | Object Ownership (`created_by`) | 2.5 |
| `evidence/screenshots/05-faculty-dashboard.png` | Faculty assigned queue (`faculty1@campus.edu`) | Assignment Scoping (`assigned_to`) | 2.5 |
| `evidence/screenshots/06-faculty-complaint-response.png` | Faculty public reply & internal note view | Comment Visibility & Workflow | 2.5 |
| `evidence/screenshots/07-hod-dashboard.png` | HOD department oversight queue (`hod.cse@campus.edu`) | Department Scoping (`department_id`) | 2.5 |
| `evidence/screenshots/08-hod-faculty-assignment.png` | HOD assigning department faculty to grievance | Function-Level RBAC (`requireHod`) | 2.5 |
| `evidence/screenshots/09-admin-dashboard.png` | Administrator aggregate metrics dashboard | Governance Separation | 2.5 |
| `evidence/screenshots/10-admin-user-management.png` | Administrator user & role provisioning screen | Admin RBAC (`requireAdmin`) | 2.5 |
| `evidence/screenshots/11-admin-audit-logs.png` | Administrator append-only security audit viewer | Audit Trail (`audit_events`) | 2.5 |
| `evidence/screenshots/12-security-bola-cross-student-denied.png` | Cross-student complaint access rejected (`404`) | BOLA Prevention (`CD-LAB-01`) | 2.5 |
| `evidence/screenshots/13-security-cross-department-denied.png` | Cross-department complaint access rejected (`404`) | Department Isolation | 2.5 |
| `evidence/security/14-security-csrf-rejection.md` | HTTP evidence of missing CSRF token rejected (`403`) | CSRF Synchronizer Defense | 2.5 |
| `evidence/security/15-security-headers-verification.md` | HTTP evidence of Helmet CSP & security headers | Browser Security Headers | 2.5 |
| `evidence/screenshots/16-security-xss-safe-rendering.png` | XSS test string rendered safely as literal text | Contextual JSX Encoding (`CD-LAB-03`) | 2.5 |
| `evidence/screenshots/17-security-internal-staff-note-isolation.png` | Student view confirming `internal_staff` notes hidden | Comment Confidentiality | 2.5 |
| `evidence/security/18-security-session-logout-invalidation.md` | HTTP evidence of server-side session revocation on logout | Session Lifecycle | 2.5 |
| `evidence/dependencies/zod-migration-report.md` | Zod `3.24.2 -> 4.6.7` security migration report | Supply-Chain Security | 2.6 |
| `evidence/dependencies/npm-audit-final.md` | Clean `npm audit --omit=dev` verification (`0` vulns) | Production Dependency Audit | 2.6 |
| `evidence/dependencies/npm-audit-summary.md` | Dependency advisory resolution summary | Production Dependency Audit | 2.6 |
| `evidence/dependencies/dependency-tree-final.txt` | Production npm dependency tree snapshot | Supply-Chain Inventory | 2.6 |
| `evidence/dependencies/regression-results.md` | Post-Zod-4 migration regression test log | Schema & API Regression | 2.6 |

---

## 2. Phase 3 — Isolated Vulnerability Lab Baseline Evidence

| Repository-Relative Path | Description | Related Control / Vulnerability | Phase |
| :--- | :--- | :--- | :---: |
| `lab/evidence/LAB_EVIDENCE_INDEX.md` | Vulnerability lab & VAPT master evidence index | Lab Containment & `CD-LAB-01..05` | 3 / 4 |
| `lab/evidence/screenshots/lab-01-dashboard.png` | Isolated Vulnerability Lab dashboard & warning banner | Lab Safety Gate (`:4001`) | 3 |
| `lab/evidence/screenshots/lab-02-bola-idor.png` | Lab BOLA demonstration (`Student 2` reads `Student 1`) | `CD-LAB-01` (BOLA / IDOR) | 3 |
| `lab/evidence/screenshots/lab-03-bfla.png` | Lab BFLA demonstration (`Student 1` assigns faculty) | `CD-LAB-02` (BFLA) | 3 |
| `lab/evidence/screenshots/lab-04-stored-xss.png` | Lab Stored XSS unencoded HTML view (`#xss-marker`) | `CD-LAB-03` (Stored XSS) | 3 |
| `lab/evidence/screenshots/lab-05-sqli.png` | Lab SQL injection boolean tautology search output | `CD-LAB-04` (SQL Injection) | 3 |
| `lab/evidence/screenshots/lab-06-auth-enum.png` | Lab user enumeration & unthrottled 6x login probe | `CD-LAB-05` (Auth Abuse) | 3 |
| `lab/reports/CD-LAB-01.md` | Phase 3 scenario specification for BOLA / IDOR | `CD-LAB-01` | 3 |
| `lab/reports/CD-LAB-02.md` | Phase 3 scenario specification for BFLA | `CD-LAB-02` | 3 |
| `lab/reports/CD-LAB-03.md` | Phase 3 scenario specification for Stored XSS | `CD-LAB-03` | 3 |
| `lab/reports/CD-LAB-04.md` | Phase 3 scenario specification for SQL Injection | `CD-LAB-04` | 3 |
| `lab/reports/CD-LAB-05.md` | Phase 3 scenario specification for Auth Abuse | `CD-LAB-05` | 3 |

---

## 3. Phase 4 — Vulnerability Assessment and Penetration Testing (VAPT) Evidence

| Repository-Relative Path | Description | Related Control / Vulnerability | Phase |
| :--- | :--- | :--- | :---: |
| `lab/reports/VAPT_SUMMARY.md` | Master VAPT executive summary & verified CVSS v3.1 table | `CD-LAB-01..05` | 4 / 5 |
| `lab/reports/VAPT_EXECUTION_REGISTER.md` | 12-assertion VAPT live test execution register | `CD-LAB-01..05` | 4 |
| `lab/reports/CD-LAB-01-VAPT.md` | Detailed VAPT report for BOLA (CVSS v3.1: `6.5`) | `CD-LAB-01` (CWE-639) | 4 / 5 |
| `lab/reports/CD-LAB-02-VAPT.md` | Detailed VAPT report for BFLA (CVSS v3.1: `5.4`) | `CD-LAB-02` (CWE-285) | 4 / 5 |
| `lab/reports/CD-LAB-03-VAPT.md` | Detailed VAPT report for Stored XSS (CVSS v3.1: `5.4`) | `CD-LAB-03` (CWE-79) | 4 / 5 |
| `lab/reports/CD-LAB-04-VAPT.md` | Detailed VAPT report for SQLi (CVSS v3.1: `5.3`) | `CD-LAB-04` (CWE-89) | 4 / 5 |
| `lab/reports/CD-LAB-05-VAPT.md` | Detailed VAPT report for Auth Abuse (CVSS v3.1: `5.3`) | `CD-LAB-05` (CWE-204 / CWE-307) | 4 / 5 |
| `lab/evidence/vapt/CD-LAB-01/raw-traffic.json` | Redacted HTTP request/response log (Lab vs Secure BOLA) | `CD-LAB-01` | 4 |
| `lab/evidence/vapt/CD-LAB-01/evidence.md` | Formatted BOLA HTTP traffic dossier | `CD-LAB-01` | 4 |
| `lab/evidence/vapt/CD-LAB-02/raw-traffic.json` | Redacted HTTP request/response log (Lab vs Secure BFLA) | `CD-LAB-02` | 4 |
| `lab/evidence/vapt/CD-LAB-02/evidence.md` | Formatted BFLA HTTP traffic dossier | `CD-LAB-02` | 4 |
| `lab/evidence/vapt/CD-LAB-03/raw-traffic.json` | Redacted HTTP request/response log (Lab HTML vs Secure CSP) | `CD-LAB-03` | 4 |
| `lab/evidence/vapt/CD-LAB-03/evidence.md` | Formatted Stored XSS HTTP traffic dossier | `CD-LAB-03` | 4 |
| `lab/evidence/vapt/CD-LAB-04/raw-traffic.json` | Redacted HTTP request/response log (Lab vs Secure SQLi) | `CD-LAB-04` | 4 |
| `lab/evidence/vapt/CD-LAB-04/evidence.md` | Formatted SQL Injection HTTP traffic dossier | `CD-LAB-04` | 4 |
| `lab/evidence/vapt/CD-LAB-05/raw-traffic.json` | Redacted HTTP request/response log (Enum & 6x login burst) | `CD-LAB-05` | 4 |
| `lab/evidence/vapt/CD-LAB-05/evidence.md` | Formatted Auth Abuse HTTP traffic dossier | `CD-LAB-05` | 4 |
| `lab/evidence/vapt/isolation-verification.json` | Runtime isolation verification record | Lab Containment | 4 |
| `lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png` | VAPT PoC screenshot: unauthorized peer read in Lab | `CD-LAB-01` | 4 |
| `lab/evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png` | VAPT PoC screenshot: student assigns faculty in Lab | `CD-LAB-02` | 4 |
| `lab/evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png` | VAPT PoC screenshot: `#xss-marker` DOM injection in Lab | `CD-LAB-03` | 4 |
| `lab/evidence/vapt/screenshots/vapt-04-sqli-tautology-results.png` | VAPT PoC screenshot: boolean SQLi tautology results | `CD-LAB-04` | 4 |
| `lab/evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png` | VAPT PoC screenshot: user enumeration & zero 429s | `CD-LAB-05` | 4 |

---

## 4. Phase 5 — Security Remediation Evidence

| Repository-Relative Path | Description | Related Control / Vulnerability | Phase |
| :--- | :--- | :--- | :---: |
| `evidence/remediation/PHASE-5-REMEDIATION-REPORT.md` | Master Phase 5 security remediation report | `CD-LAB-01..05` Remediations | 5 |
| `evidence/remediation/REGRESSION-TEST-RESULTS.md` | Full Phase 5 regression & `npm audit` test record | Regression Assurance | 5 |
| `evidence/remediation/SCREENSHOT-INDEX.md` | Index of 9 Playwright remediation screenshots | `CD-LAB-01..05` | 5 |
| `evidence/remediation/CD-LAB-01-REMEDIATION.md` | Remediation dossier for BOLA / IDOR | `CD-LAB-01` | 5 |
| `evidence/remediation/CD-LAB-02-REMEDIATION.md` | Remediation dossier for BFLA | `CD-LAB-02` | 5 |
| `evidence/remediation/CD-LAB-03-REMEDIATION.md` | Remediation dossier for Stored XSS | `CD-LAB-03` | 5 |
| `evidence/remediation/CD-LAB-04-REMEDIATION.md` | Remediation dossier for SQL Injection | `CD-LAB-04` | 5 |
| `evidence/remediation/CD-LAB-05-REMEDIATION.md` | Remediation dossier for User Enum & Rate Limiting | `CD-LAB-05` | 5 |
| `evidence/remediation/screenshots/rem-01-student-permitted-access.png` | Student 1 permitted access to own complaint (`200`) | `CD-LAB-01` | 5 |
| `evidence/remediation/screenshots/rem-02-cross-student-access-denied.png` | Student 2 denied access to Student 1 complaint (`404`) | `CD-LAB-01` | 5 |
| `evidence/remediation/screenshots/rem-03-unauthorized-assignment-denied.png` | Student denied faculty assignment (`403`, no UI controls) | `CD-LAB-02` | 5 |
| `evidence/remediation/screenshots/rem-04-authorized-hod-assignment.png` | Authorized CSE HOD assigns complaint to CSE faculty | `CD-LAB-02` | 5 |
| `evidence/remediation/screenshots/rem-05-stored-xss-safe-rendering.png` | Stored XSS marker rendered safely as literal text | `CD-LAB-03` | 5 |
| `evidence/remediation/screenshots/rem-06-sqli-literal-search.png` | Boolean SQLi payload treated as literal text (`0` hits) | `CD-LAB-04` | 5 |
| `evidence/remediation/screenshots/rem-07-generic-auth-failure.png` | Generic `"Invalid email or password."` error banner | `CD-LAB-05` | 5 |
| `evidence/remediation/screenshots/rem-08-auth-rate-limit.png` | Login rate-limit alert after repeated failed attempts | `CD-LAB-05` | 5 |
| `evidence/remediation/screenshots/rem-09-normal-login-dashboard.png` | Legitimate Student 1 login & dashboard access | `CD-LAB-05` | 5 |

---

## 5. Phase 6 — Independent Security Verification Evidence

| Repository-Relative Path | Description | Related Control / Vulnerability | Phase |
| :--- | :--- | :--- | :---: |
| `evidence/phase-6/PHASE-6-SECURITY-TEST-REPORT.md` | Master Phase 6 independent verification report | All Security Controls | 6 |
| `evidence/phase-6/SECURITY-TEST-EXECUTION-REGISTER.md` | 9-check independent test execution register (`P6-*`) | `CD-LAB-01..05` & Controls | 6 |
| `evidence/phase-6/SECURITY-CONTROL-MATRIX.md` | 13-row defense-in-depth control verification matrix | Auth, Sessions, RBAC, CSRF, CSP, DB | 6 |
| `evidence/phase-6/REGRESSION-RESULTS.md` | Phase 6 full regression & `npm audit` execution results | Full Suite Verification | 6 |
| `evidence/phase-6/ISOLATION-VERIFICATION.md` | Verification of 7 vulnerable-lab containment gates | Lab Isolation | 6 |
| `evidence/phase-6/FINDINGS-AND-LIMITATIONS.md` | Unresolved findings (`0`) & architectural limitations | Risk & Scope Transparency | 6 |
| `evidence/phase-6/http-evidence/revalidation-01-bola.json` | Independent BOLA revalidation HTTP summary | `CD-LAB-01` | 6 |
| `evidence/phase-6/http-evidence/revalidation-02-bfla.json` | Independent BFLA revalidation & DB state check | `CD-LAB-02` | 6 |
| `evidence/phase-6/http-evidence/revalidation-03-xss.json` | Independent XSS & CSP header revalidation | `CD-LAB-03` | 6 |
| `evidence/phase-6/http-evidence/revalidation-04-sqli.json` | Independent SQLi tautology revalidation | `CD-LAB-04` | 6 |
| `evidence/phase-6/http-evidence/revalidation-05-auth.json` | Independent uniform auth & 6x rate-limit revalidation | `CD-LAB-05` | 6 |
| `evidence/phase-6/http-evidence/controls-verification.json` | Session rotation, idle expiry, CSRF, Origin, UUID & `100kb` checks | Defense-in-Depth Controls | 6 |
| `evidence/phase-6/http-evidence/isolation-verification.json` | Startup gate, `/lab/*` 404, and cross-import scan output | Lab Isolation | 6 |
| `evidence/phase-6/screenshots/p6-01-secure-xss-inert-dom.png` | Browser verification: `#xss-marker` rendered as plain text | `CD-LAB-03` & CSP | 6 |
| `evidence/phase-6/screenshots/p6-02-secure-auth-rate-limit.png` | Browser verification: `429` rate-limit banner | `CD-LAB-05` | 6 |
| `evidence/phase-6/screenshots/p6-03-secure-bola-denied.png` | Browser verification: cross-student complaint denied | `CD-LAB-01` | 6 |
| `evidence/phase-6/screenshots/p6-04-secure-sqli-literal-search.png` | Browser verification: SQLi literal search (`0` results) | `CD-LAB-04` | 6 |
