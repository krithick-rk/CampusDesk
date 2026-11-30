<div align="center">

# [UNIVERSITY / INSTITUTION NAME]
### [DEPARTMENT OF COMPUTER SCIENCE AND ENGINEERING]

---

## Web Application Security — [COURSE CODE]
### CIA 3 — Component 1 & 2
### Secure Web Application Development: Design, Implementation and Security Testing

## **Case Study: CampusDesk — Secure University Student Services and Grievance Management System**

---

*Submitted by*

**[STUDENT NAME 1] ([REGISTER NUMBER])**  
**[PROGRAMME / SPECIALIZATION, e.g., B.Tech — CSE]**

*(Add additional team member placeholders here if applicable)*

---

*Submitted to*

**[INSTRUCTOR / PROFESSOR NAME]**  
**[DEPARTMENT / FACULTY TITLE]**

---

**November 2026**

</div>

<div style="page-break-after: always;"></div>

---

## ABSTRACT

This report presents the secure architecture, defense-in-depth implementation, controlled vulnerability laboratory, penetration testing (VAPT), security remediation, and independent verification of **CampusDesk**, a full-stack university student services and grievance management system developed for the Web Application Security (CIA 3) assessment using React 19, Express 5, TypeScript 5.8, SQLite 3 (`better-sqlite3` in Write-Ahead Logging mode), and patched Zod `4.6.7`. University grievance platforms centralize sensitive academic, facilities, disciplinary, and personal student complaints across multiple institutional roles—**Student**, **Faculty**, **Head of Department (HOD)**, and **Administrator**—making server-authoritative access control, injection prevention, session hygiene, and tamper-evident auditing essential.

The report (i) analyses the functional, non-functional, and security requirements, role boundaries, critical assets, relational schema, and request flows; (ii) explains the secure-by-default design principles and layered middleware pipeline; (iii) documents fourteen implemented security mechanisms with source-code listings, architectural diagrams, running application screenshots, and mappings to OWASP Top 10:2021 and OWASP API Security Top 10:2023; (iv) examines five intentional weaknesses (`CD-LAB-01` BOLA/IDOR, `CD-LAB-02` BFLA, `CD-LAB-03` Stored XSS, `CD-LAB-04` SQL Injection, and `CD-LAB-05` User Enumeration & Unthrottled Authentication) isolated inside an opt-in loopback laboratory (`127.0.0.1:4001`); (v) records comparative VAPT findings with mathematically verified CVSS v3.1 scores and before-and-after remediation proofs against the hardened application (`127.0.0.1:4000` / `127.0.0.1:5173`); and (vi) evaluates architectural limitations using a likelihood-by-impact risk register and a prioritized hardening roadmap.

**Central findings.** Across independent verification runs, the hardened CampusDesk build passed **100% of executed automated checks**—**46/46** unit tests, **27/27** API integration tests, **8/8** comparative lab tests, **5/5** Phase 5 remediation regression tests, **9/9** Phase 6 independent verification checks, and **6/6** Playwright Chromium end-to-end test suites (**7/7** browser test cases)—while `npm audit --omit=dev` reported **0 production dependency vulnerabilities** after migrating Zod to `4.6.7`. All five intentional weaknesses were confirmed exploitable in the isolated lab (`CVSS v3.1` base scores `5.3` to `6.5`, Medium) and confirmed completely neutralized in the secure application. Remaining architectural constraints—in-memory rate-limiter state, non-mathematical Node.js timing parity, plain-text-only complaint rendering, and local HTTP development versus TLS deployment—are transparently documented with concrete production treatment plans.

<div align="center"><b>I</b></div>
<div style="page-break-after: always;"></div>

---

## PREFACE

This report has been prepared for **CIA 3 (Components 1 and 2)** of the Web Application Security curriculum. The objective of the assignment was to architect, build, assess, remediate, and independently verify a realistic multi-role web application while demonstrating both offensive vulnerability reproduction and defensive security engineering within a safe local environment.

The report is organized into twelve chapters and three appendices. **Chapter 1** introduces the university grievance domain, problem statement, objectives, and scope. **Chapter 2** analyses system requirements, application modules, role permissions, critical assets, and core user journeys with real screenshots of the running interface. **Chapter 3** details the technology stack, layered system architecture, request pipeline, complaint state machine, and lab isolation topology. **Chapter 4** presents the nine-table SQLite database design, foreign-key invariants, append-only triggers, and atomic transactions. **Chapter 5** explains the fourteen security mechanisms implemented in the hardened build with code excerpts and OWASP mappings. **Chapter 6** documents the five intentional weaknesses in the isolated vulnerability lab (`CD-LAB-01` through `CD-LAB-05`). **Chapter 7** presents the VAPT methodology, proof-of-concept traffic, and verified CVSS v3.1 ratings. **Chapter 8** details the code-level remediations and before-and-after browser evidence. **Chapter 9** covers Phase 6 independent security verification. **Chapter 10** consolidates all test suite results. **Chapter 11** evaluates remaining deployment risks and future enhancements, and **Chapter 12** concludes the study, followed by references and Appendices A–C.

All testing and evidence collection were performed strictly on the local loopback interface (`127.0.0.1`) using synthetic `@campus.edu` accounts and fabricated grievance records. No real university systems or personal data were used at any stage.

<div align="center"><b>II</b></div>
<div style="page-break-after: always;"></div>

---

## TABLE OF CONTENTS (INDEX)

| Chapter / Section | Content | Page / Ref |
| :--- | :--- | :---: |
| — | **Title Page** | Cover |
| — | **Abstract** | I |
| — | **Preface** | II |
| — | **Table of Contents (Index)** | III |
| — | **List of Symbols and Abbreviations** | IV |
| — | **List of Figures (Diagrams & Screenshots)** | V |
| — | **List of Tables** | VII |
| **1** | **Introduction and Problem Statement** | **1** |
| 1.1 | Background and Motivation | 1 |
| 1.2 | Problem Statement & Security Imperatives in Grievance Systems | 1 |
| 1.3 | Project Objectives | 2 |
| 1.4 | Application Profile & Rationale for Choosing CampusDesk | 2 |
| 1.5 | Scope, Methodology and Limitations | 3 |
| **2** | **System Requirements and Application Analysis** | **4** |
| 2.1 | Functional and Non-Functional Requirements | 4 |
| 2.2 | Security Requirements | 5 |
| 2.3 | Application Modules and Guarding Controls | 5 |
| 2.4 | Users, Roles, Synthetic Accounts and Scope of Access | 6 |
| 2.5 | Critical Asset Register with CIA Ratings | 7 |
| 2.6 | Core Use Cases and Running Application Walkthrough | 8 |
| **3** | **System Architecture and Technology Stack** | **14** |
| 3.1 | Technology Stack and Security Relevance | 14 |
| 3.2 | Layered System Architecture and Data Flows (`F1`–`F6`) | 15 |
| 3.3 | Frontend, Backend, API and Database Request Pipeline | 16 |
| 3.4 | Complaint Lifecycle State Machine | 17 |
| 3.5 | Secure Application Build vs. Isolated Vulnerability Lab Build | 18 |
| **4** | **Database Design and Integrity Controls** | **19** |
| 4.1 | Nine-Table Relational Data Model | 19 |
| 4.2 | Connection PRAGMAs, CHECK Constraints and Foreign Keys | 20 |
| 4.3 | Append-Only Triggers on Audit and Status History | 21 |
| 4.4 | Atomic `BEGIN IMMEDIATE` Transactions and Sequential Ticket Refs | 21 |
| **5** | **Secure Application Implementation** | **22** |
| 5.1 | Authentication, Password Policy and Salted Async `scrypt` | 22 |
| 5.2 | Server-Side Session Management and HMAC CSRF Protection | 24 |
| 5.3 | Three-Tier Authorization: Function, Department/Object & Comment Scope | 25 |
| 5.4 | Strict Zod `4.6.7` Validation and Parameterized SQL Defense | 28 |
| 5.5 | Contextual React Output Encoding, Security Headers and CSP | 29 |
| 5.6 | Append-Only Audit Trail and Fail-Secure Error Handling | 31 |
| 5.7 | Mapping to OWASP Top 10:2021 and OWASP API Security Top 10:2023 | 32 |
| **6** | **Vulnerability Lab Implementation (`CD-LAB-01` to `CD-LAB-05`)** | **33** |
| 6.1 | Academic Purpose and Fail-Closed Containment Gates | 33 |
| 6.2 | Overview of the Five Intentional Weaknesses | 34 |
| 6.3 | `CD-LAB-01`: Broken Object-Level Authorization (BOLA / IDOR) | 34 |
| 6.4 | `CD-LAB-02`: Broken Function-Level Authorization (BFLA) | 36 |
| 6.5 | `CD-LAB-03`: Stored Cross-Site Scripting (Stored XSS) | 37 |
| 6.6 | `CD-LAB-04`: SQL Injection (Read-Only Bounded Search) | 38 |
| 6.7 | `CD-LAB-05`: User Enumeration and Unthrottled Authentication | 39 |
| **7** | **Vulnerability Assessment and Penetration Testing (VAPT)** | **41** |
| 7.1 | Assessment Scope, Target Environments and Rules of Engagement | 41 |
| 7.2 | VAPT Methodology and Security Lifecycle | 41 |
| 7.3 | Confirmed Findings and Verified CVSS v3.1 Scoring Justifications | 42 |
| 7.4 | VAPT Proof-of-Concept Visual Evidence and Secure Counterpart Comparison | 44 |
| **8** | **Security Remediation** | **47** |
| 8.1 | Remediation Strategy and Lab Preservation | 47 |
| 8.2 | Code-Level Remediations for `CD-LAB-01` through `CD-LAB-05` | 47 |
| 8.3 | Before-and-After Remediation Comparison and Browser Evidence | 48 |
| **9** | **Independent Security Verification (Phase 6)** | **53** |
| 9.1 | Independent Revalidation of the Five Attack Vectors | 53 |
| 9.2 | Verification of Additional Defense-in-Depth Controls | 53 |
| 9.3 | Vulnerable Lab Isolation Verification | 56 |
| 9.4 | Supply-Chain Security and Zod `4.6.7` Migration Audit | 56 |
| **10** | **Results and Discussion** | **57** |
| 10.1 | Composition of the Automated Test and Verification Suites | 57 |
| 10.2 | Execution Results by Suite (Unit, API, Lab, Security, Phase 6, E2E, Audit) | 57 |
| 10.3 | Discussion of Defense-in-Depth Effectiveness | 59 |
| **11** | **Limitations, Risk Assessment and Future Enhancements** | **60** |
| 11.1 | Documented Architectural Limitations | 60 |
| 11.2 | Threat and Risk Register for Production Deployment (`L x I`) | 60 |
| 11.3 | Prioritized Hardening Roadmap and Future Enhancements | 62 |
| **12** | **Conclusion** | **63** |
| **13** | **References** | **64** |
| **Appendix A** | **Complete Role and Permission Matrix** | **65** |
| **Appendix B** | **Automated Test Case Catalogue and Verification Results** | **66** |
| **Appendix C** | **How to Reproduce the Secure Build, Lab Build and Test Results** | **68** |

<div align="center"><b>III</b></div>
<div style="page-break-after: always;"></div>

---

## LIST OF SYMBOLS AND ABBREVIATIONS

### Symbols

| Symbol | Meaning |
| :---: | :--- |
| `x` | Multiplication in risk scoring (`Risk Score = Likelihood x Impact`) |
| `->` | Unidirectional data flow or state transition |
| `<->` | Bidirectional request/response data flow |
| `●` | Role holds the specified permission in Appendix A |
| `○` | Conditional permission (requires audited `support_access_enabled = 1` justification) |
| `L, I` | Likelihood (`1–5`) and Impact (`1–5`) ratings in the Risk Register (Table 23) |
| `C, I, A` | Confidentiality, Integrity, and Availability impact ratings (`H`, `M`, `L`, `N`) |
| `P1, P2, P3` | Remediation / hardening priorities (`P1`: immediate, `P2`: short-term, `P3`: medium-term) |
| `F1`–`F6` | Numbered architectural data flows across trust boundaries (Figure 1, Table 5) |
| `CD-LAB-01..05` | Identifiers of the five intentional vulnerability scenarios in `lab/vulnerable/` |
| `REM-01..05` | Identifiers of the Phase 5 security remediation regression test cases |
| `P6-*` | Identifiers of the Phase 6 independent verification test cases |

### Abbreviations

| Abbreviation | Full Form |
| :--- | :--- |
| **ABAC** | Attribute-Based Access Control (ownership `created_by` & department `department_id` scoping) |
| **ADR** | Architecture Decision Record |
| **API** | Application Programming Interface |
| **ASVS** | OWASP Application Security Verification Standard |
| **BFLA** | Broken Function-Level Authorization (OWASP API5:2023) |
| **BOLA** | Broken Object-Level Authorization (OWASP API1:2023) |
| **CIA** | Confidentiality, Integrity, and Availability |
| **CORS** | Cross-Origin Resource Sharing |
| **CSE / ECE** | Computer Science & Engineering / Electronics & Communication Engineering |
| **CSP** | Content Security Policy |
| **CSRF** | Cross-Site Request Forgery |
| **CVSS** | Common Vulnerability Scoring System (FIRST.org v3.1) |
| **CWE** | Common Weakness Enumeration (MITRE) |
| **DDL** | Data Definition Language (SQLite schema migrations) |
| **DOM** | Document Object Model |
| **DTO** | Data Transfer Object |
| **E2E** | End-to-End Browser Automation Testing (Playwright Chromium) |
| **GHSA** | GitHub Security Advisory |
| **HMAC** | Hash-based Message Authentication Code (`HMAC-SHA256`) |
| **HOD** | Head of Department |
| **HSTS** | HTTP Strict Transport Security |
| **HTTP(S)** | Hypertext Transfer Protocol (Secure) |
| **IDOR** | Insecure Direct Object Reference |
| **JSON** | JavaScript Object Notation |
| **JSX** | JavaScript Syntax Extension (React contextual output encoding) |
| **KDF** | Key Derivation Function (`node:crypto.scrypt`) |
| **MFA** | Multi-Factor Authentication |
| **OWASP** | Open Worldwide Application Security Project |
| **PoC** | Proof of Concept |
| **RBAC** | Role-Based Access Control |
| **REST** | Representational State Transfer |
| **SAST** | Static Application Security Testing (Semgrep) |
| **SPA** | Single-Page Application (React 19 + Vite 6) |
| **SQLi** | SQL Injection |
| **TLS** | Transport Layer Security |
| **UUIDv4** | Universally Unique Identifier version 4 (RFC 4122) |
| **VAPT** | Vulnerability Assessment and Penetration Testing |
| **WAL** | Write-Ahead Logging (SQLite concurrency mode) |
| **WCAG** | Web Content Accessibility Guidelines (v2.2 AA) |
| **XSS** | Cross-Site Scripting |

<div align="center"><b>IV</b></div>
<div style="page-break-after: always;"></div>

---

## LIST OF FIGURES

| Fig. No. | Title | Type | Section |
| :---: | :--- | :---: | :---: |
| **Figure 1** | Layered architecture of CampusDesk with trust boundaries and data flows `F1`–`F6` | Diagram | 3.2 |
| **Figure 2** | Secure application login screen (`01-login-screen.png`) | Screenshot | 2.6 |
| **Figure 3** | Student dashboard showing role-scoped grievances (`02-student-dashboard.png`) | Screenshot | 2.6 |
| **Figure 4** | Student new grievance submission form (`03-student-complaint-submission.png`) | Screenshot | 2.6 |
| **Figure 5** | Student complaint detail and status timeline view (`04-student-complaint-details.png`) | Screenshot | 2.6 |
| **Figure 6** | Faculty assigned complaint queue (`05-faculty-dashboard.png`) | Screenshot | 2.6 |
| **Figure 7** | Faculty complaint response and status transition view (`06-faculty-complaint-response.png`) | Screenshot | 2.6 |
| **Figure 8** | HOD department oversight dashboard (`07-hod-dashboard.png`) | Screenshot | 2.6 |
| **Figure 9** | HOD assigning a department faculty member to a grievance (`08-hod-faculty-assignment.png`) | Screenshot | 2.6 |
| **Figure 10** | Administrator governance and aggregate metrics dashboard (`09-admin-dashboard.png`) | Screenshot | 2.6 |
| **Figure 11** | Administrator user and role management view (`10-admin-user-management.png`) | Screenshot | 2.6 |
| **Figure 12** | Administrator append-only security audit log viewer (`11-admin-audit-logs.png`) | Screenshot | 2.6 |
| **Figure 13** | Layered Express 5 request pipeline and middleware decision flow | Diagram | 3.3 |
| **Figure 14** | CampusDesk 7-state complaint lifecycle state machine | Diagram | 3.4 |
| **Figure 15** | Architectural isolation between the Secure Build (`:5173`/`:4000`) and Lab Build (`:4001`) | Diagram | 3.5 |
| **Figure 16** | Nine-table SQLite relational data model grouped by security domain | Diagram | 4.1 |
| **Figure 17** | Authentication, dummy-hash `scrypt` parity, rate-limiting, and session rotation flow | Diagram | 5.1 |
| **Figure 18** | Three-tier authorization decision flow: function, object/department, and comment visibility | Diagram | 5.3 |
| **Figure 19** | Secure mode BOLA defense: cross-student complaint access denied (`12-security-bola-cross-student-denied.png`) | Screenshot | 5.3 |
| **Figure 20** | Secure mode department isolation: cross-department access denied (`13-security-cross-department-denied.png`) | Screenshot | 5.3 |
| **Figure 21** | Comment visibility isolation: `internal_staff` notes hidden from student (`17-security-internal-staff-note-isolation.png`) | Screenshot | 5.3 |
| **Figure 22** | Secure mode XSS defense: stored script payload rendered as inert text (`16-security-xss-safe-rendering.png`) | Screenshot | 5.5 |
| **Figure 23** | Isolated Vulnerability Lab dashboard and safety banner on `:4001` (`lab-01-dashboard.png`) | Screenshot | 6.1 |
| **Figure 24** | Lab `CD-LAB-01` BOLA demonstration: Student 2 reads Student 1's grievance (`lab-02-bola-idor.png`) | Screenshot | 6.3 |
| **Figure 25** | Lab `CD-LAB-02` BFLA demonstration: Student 1 assigns faculty (`lab-03-bfla.png`) | Screenshot | 6.4 |
| **Figure 26** | Lab `CD-LAB-03` Stored XSS demonstration: unencoded `#xss-marker` in DOM (`lab-04-stored-xss.png`) | Screenshot | 6.5 |
| **Figure 27** | Lab `CD-LAB-04` SQL Injection demonstration: boolean tautology returns 4 rows (`lab-05-sqli.png`) | Screenshot | 6.6 |
| **Figure 28** | Lab `CD-LAB-05` User Enumeration & unthrottled 6x login burst (`lab-06-auth-enum.png`) | Screenshot | 6.7 |
| **Figure 29** | End-to-end VAPT lifecycle: identification, exploitation, remediation, and verification | Diagram | 7.2 |
| **Figure 30** | Phase 4 VAPT PoC evidence for `CD-LAB-01` BOLA (`vapt-01-bola-unauthorized-access.png`) | Screenshot | 7.4 |
| **Figure 31** | Phase 4 VAPT PoC evidence for `CD-LAB-02` BFLA (`vapt-02-bfla-student-assignment.png`) | Screenshot | 7.4 |
| **Figure 32** | Phase 4 VAPT PoC evidence for `CD-LAB-03` Stored XSS (`vapt-03-xss-dom-and-console.png`) | Screenshot | 7.4 |
| **Figure 33** | Phase 4 VAPT PoC evidence for `CD-LAB-04` SQL Injection (`vapt-04-sqli-tautology-results.png`) | Screenshot | 7.4 |
| **Figure 34** | Phase 4 VAPT PoC evidence for `CD-LAB-05` User Enumeration (`vapt-05-auth-user-enum-comparison.png`) | Screenshot | 7.4 |
| **Figure 35** | Phase 5 Remediation: Student 1 permitted access to own complaint (`rem-01-student-permitted-access.png`) | Screenshot | 8.3 |
| **Figure 36** | Phase 5 Remediation: Student 2 denied access to Student 1's complaint (`rem-02-cross-student-access-denied.png`) | Screenshot | 8.3 |
| **Figure 37** | Phase 5 Remediation: Student unauthorized assignment denied (`rem-03-unauthorized-assignment-denied.png`) | Screenshot | 8.3 |
| **Figure 38** | Phase 5 Remediation: Authorized CSE HOD assignment succeeding (`rem-04-authorized-hod-assignment.png`) | Screenshot | 8.3 |
| **Figure 39** | Phase 5 Remediation: Stored XSS marker rendered safely as literal text (`rem-05-stored-xss-safe-rendering.png`) | Screenshot | 8.3 |
| **Figure 40** | Phase 5 Remediation: SQLi boolean tautology treated as literal search (`rem-06-sqli-literal-search.png`) | Screenshot | 8.3 |
| **Figure 41** | Phase 5 Remediation: Uniform generic authentication error (`rem-07-generic-auth-failure.png`) | Screenshot | 8.3 |
| **Figure 42** | Phase 5 Remediation: Sliding-window `429` login rate-limit banner (`rem-08-auth-rate-limit.png`) | Screenshot | 8.3 |
| **Figure 43** | Phase 5 Remediation: Normal legitimate student login and dashboard (`rem-09-normal-login-dashboard.png`) | Screenshot | 8.3 |
| **Figure 44** | Phase 6 Independent Verification: XSS inert DOM verification (`p6-01-secure-xss-inert-dom.png`) | Screenshot | 9.2 |
| **Figure 45** | Phase 6 Independent Verification: Login rate-limit verification (`p6-02-secure-auth-rate-limit.png`) | Screenshot | 9.2 |
| **Figure 46** | Phase 6 Independent Verification: Cross-student BOLA denial (`p6-03-secure-bola-denied.png`) | Screenshot | 9.2 |
| **Figure 47** | Phase 6 Independent Verification: SQLi literal search verification (`p6-04-secure-sqli-literal-search.png`) | Screenshot | 9.2 |

<div align="center"><b>V</b></div>
<div style="page-break-after: always;"></div>

---

## LIST OF TABLES

| Table No. | Title | Section |
| :---: | :--- | :---: |
| **Table 1** | Functional, non-functional, and security requirements of CampusDesk | 2.1 |
| **Table 2** | CampusDesk application modules and guarding server-side controls | 2.3 |
| **Table 3** | Institutional roles, synthetic demonstration accounts, and scope of access | 2.4 |
| **Table 4** | Critical asset register with Confidentiality, Integrity, and Availability ratings | 2.5 |
| **Table 5** | Technology stack and security relevance of each workspace dependency | 3.1 |
| **Table 6** | Architectural data flows `F1`–`F6` and boundary protections | 3.2 |
| **Table 7** | Comparison of Secure Application Build vs. Isolated Vulnerability Lab Build | 3.5 |
| **Table 8** | Nine-table SQLite relational schema, constraints, and security purpose | 4.1 |
| **Table 9** | Secure design principles and where they appear in the CampusDesk codebase | 5.0 |
| **Table 10** | Authentication, password hashing, session, and rate-limiting controls | 5.1 |
| **Table 11** | HTTP security response headers enforced by Helmet on the secure build | 5.5 |
| **Table 12** | Mapping of CampusDesk controls to OWASP Top 10:2021 & OWASP API Top 10:2023 | 5.7 |
| **Table 13** | Summary of the five intentional weaknesses in `lab/vulnerable/` (`CD-LAB-01..05`) | 6.2 |
| **Table 14** | Verified CVSS v3.1 base scores, vector strings, and metric justifications | 7.3 |
| **Table 15** | Side-by-side VAPT probe results: Vulnerable Lab (`:4001`) vs. Secure API (`:4000`) | 7.4 |
| **Table 16** | Remediation summary: vulnerable code pattern, secure fix, and verification test | 8.2 |
| **Table 17** | Phase 6 independent security test execution register (`P6-*`) | 9.1 |
| **Table 18** | Phase 6 defense-in-depth security control verification matrix | 9.2 |
| **Table 19** | Phase 6 vulnerable lab isolation verification results | 9.3 |
| **Table 20** | Static typecheck, production build, and `npm audit --omit=dev` results | 10.1 |
| **Table 21** | Node.js unit, API integration, lab comparative, and security regression results | 10.2 |
| **Table 22** | Playwright Chromium end-to-end and visual verification suite results | 10.2 |
| **Table 23** | NIST SP 800-30 style threat and risk register (`Likelihood x Impact`) for production | 11.2 |
| **Table 24** | Prioritized hardening roadmap mapped to OWASP ASVS and ISO/IEC 27001:2022 | 11.3 |
| **Table 25** | Complete role and permission matrix (`student`, `faculty`, `hod`, `admin`, `admin_support`) | Appendix A |
| **Table 26** | Complete automated test case catalogue and verification status | Appendix B |

<div align="center"><b>VI</b></div>
<div style="page-break-after: always;"></div>

---

## 1. INTRODUCTION AND PROBLEM STATEMENT

### 1.1 Background and Motivation
Web applications are attacked through the exact same HTTP channel that legitimate users rely upon. In an academic institution, student grievances and service requests span diverse operational units—computer laboratories, campus facilities, academic evaluation, hostel infrastructure, and administration. Managing these grievances over informal email threads or spreadsheets creates operational blind spots, delayed resolutions, and accidental disclosure of confidential student complaints.

**CampusDesk** addresses this need by providing a role-scoped web portal where students submit and track grievances, Heads of Department (HODs) triage and assign tickets, faculty members investigate and resolve assigned cases, and administrators oversee user directories and security audit trails.

### 1.2 Problem Statement & Security Imperatives in Grievance Systems
Centralizing university grievances into a multi-tenant web application introduces critical security challenges across the CIA triad:
1. **Confidentiality of Peer & Departmental Records:** A student's grievance may describe academic disputes, personal accommodations, or laboratory incidents. If an API endpoint looks up records solely by primary key (`GET /api/complaints/:id`) without enforcing caller ownership (`created_by`) or department scoping (`department_id`), any authenticated student can harvest peer grievances (**Broken Object-Level Authorization / BOLA**). Similarly, internal staff deliberation notes (`internal_staff`) must never leak to student sessions.
2. **Integrity of Triage & Administrative Workflows:** Only an authorized HOD should assign complaints to faculty within their own department, and only administrators should provision users or inspect audit logs. Relying on hidden React UI controls without server-side role enforcement permits **Broken Function-Level Authorization (BFLA)**.
3. **Resilience Against Injection & Credential Abuse:** Free-text complaint descriptions and search filters expose the system to **Stored Cross-Site Scripting (XSS)** and **SQL Injection (SQLi)** if output encoding, Content Security Policy (CSP), and parameterized queries are omitted. Public login endpoints without uniform error responses and rate limiting enable **User Enumeration** and brute-force attacks.

### 1.3 Project Objectives
The objectives of the CampusDesk CIA 3 project are to:
- **Architect and implement a secure-by-default full-stack web application** (`apps/web`, `apps/api`, `packages/shared`, `database/`) enforcing salted async `scrypt` authentication, hashed 256-bit server-side sessions, HMAC CSRF tokens, three-tier RBAC/ABAC authorization, strict Zod `4.6.7` validation, parameterized SQLite queries, contextual React output encoding, Helmet security headers, and append-only audit triggers.
- **Construct an isolated, opt-in Vulnerability Lab** (`lab/vulnerable/` on `127.0.0.1:4001`) that safely demonstrates five classic OWASP weaknesses (`CD-LAB-01` through `CD-LAB-05`) on synthetic data without weakening the production build.
- **Execute controlled Vulnerability Assessment and Penetration Testing (VAPT)** comparing the vulnerable lab against the hardened build, supported by redacted HTTP dossiers, browser DOM/console captures, and mathematically verified CVSS v3.1 scores.
- **Verify all remediations and defense-in-depth controls** through independent unit, API, security regression, and Playwright Chromium browser tests alongside a zero-vulnerability production dependency audit.

### 1.4 Application Profile & Rationale for Choosing CampusDesk
CampusDesk models a realistic multi-department university environment pre-seeded with four departments (`CSE`, `ECE`, `FAC`, `IT`), four complaint categories (`Facilities`, `IT Support`, `Academics`, `Administration`), twelve synthetic user accounts across four roles (plus active/suspended and support-enabled variants), and complaints spanning every lifecycle state (`submitted`, `triaged`, `assigned`, `in_progress`, `resolved`, `closed`, `reopened`). It was chosen as a Web Application Security case study because:
- **Complete Syllabus Coverage:** It exercises authentication, password hashing, session rotation, CSRF, function-level RBAC, object-level ownership, department isolation, field/comment filtering, search parameterization, XSS encoding, CSP, and tamper-evident auditing in one cohesive codebase.
- **Built-in Experimental Control:** Running the hardened application (`:5173` / `:4000`) alongside the isolated lab (`:4001`) provides a scientific control group—every attack payload succeeds demonstrably in the lab and fails safely in the secure build.
- **Strict Synthetic & Loopback Safety:** All identities use `@campus.edu` synthetic fixtures and both servers fail closed if `HOST !== '127.0.0.1'`.

### 1.5 Scope, Methodology and Limitations
The methodology followed a seven-phase DevSecOps lifecycle: **Phase 0** workstation & tool discovery, **Phase 1A** technical specification & ADR reconciliation (`docs/`), **Phase 2** full-stack secure development, **Phase 2.5** visual & security evidence capture, **Phase 2.6** supply-chain migration from `zod@3.24.2` to `zod@4.6.7`, **Phase 3** isolated vulnerability lab implementation, **Phase 4** controlled VAPT & CVSS v3.1 scoring, **Phase 5** remediation regression verification, and **Phase 6** independent verification. Architectural limitations (in-memory rate limiting, non-mathematical timing parity in Node.js, plain-text-only complaints, and local HTTP vs. TLS flags) are analysed in Chapter 11.

<div style="page-break-after: always;"></div>

---

## 2. SYSTEM REQUIREMENTS AND APPLICATION ANALYSIS

### 2.1 Functional, Non-Functional and Security Requirements
Table 1 consolidates the functional, non-functional, and security requirements governing CampusDesk.

**Table 1: Functional, non-functional, and security requirements of CampusDesk**

| ID | Category | Requirement Description | Verification Suite |
| :---: | :--- | :--- | :--- |
| **FR-01** | Functional | Role-aware institutional login, session inspection (`/api/me`), and server-side logout | `AUTH-01..07`, `UI-01a` |
| **FR-02** | Functional | Student grievance creation with sequential `CD-<YYYY>-<NNNN>` reference generation | `COMP-01`, `DB-02` |
| **FR-03** | Functional | Scoped complaint listing with parameterized search (`q`), status, priority, category & sort filters | `COMP-02`, `INJ-01` |
| **FR-04** | Functional | HOD departmental triage (`submitted -> triaged`), metadata updates, and faculty assignment | `AUTHZ-06..08`, `UI-01a` |
| **FR-05** | Functional | Faculty investigation (`assigned -> in_progress -> resolved`) with public & `internal_staff` notes | `COMP-03..04`, `UI-01a` |
| **FR-06** | Functional | Student closure (`resolved -> closed`) or reopening (`resolved -> reopened` within 7 days) | `FLOW-01..02`, `COMP-04` |
| **FR-07** | Functional | Admin governance (users, departments, categories, metrics, audit viewer & audited support reads) | `AUTHZ-09`, `COMP-05`, `UI-01b` |
| **NFR-01** | Non-Functional | WCAG 2.2 AA accessible semantic markup, keyboard navigation, and responsive UI | Playwright E2E specs |
| **NFR-02** | Non-Functional | SQLite WAL concurrency, `foreign_keys = ON`, `busy_timeout = 5000`, `BEGIN IMMEDIATE` writes | `DB-01`, `DB-02` |
| **NFR-03** | Non-Functional | Zero production dependency vulnerabilities (`npm audit --omit=dev` exit code `0`) | Phase 2.6 / 5 / 6 Audits |
| **SEC-01** | Security | Salted async `scrypt` (`N=16384, r=8, p=1, keylen=64`), `timingSafeEqual`, dummy-hash parity | `AUTH-03 / AUTH-04` |
| **SEC-02** | Security | 256-bit opaque session tokens stored as SHA-256 digests; 30m idle & 8h absolute expiry; rotation | `AUTH-05..09`, `P6-CTRL-SESS` |
| **SEC-03** | Security | Per-session HMAC `X-CSRF-Token` on mutations + strict `Origin`/`Referer` allowlisting | `CSRF-01..02`, `P6-CTRL-CSRF-VAL` |
| **SEC-04** | Security | Three-tier authorization: route RBAC, SQL object/department predicates (`404`), comment filtering | `AUTHZ-01..10`, `REM-01..02` |
| **SEC-05** | Security | `.strict()` Zod `4.6.7` schemas, RFC 4122 UUIDv4 validation, `100kb` JSON body limit (`413`) | `INPUT-01..02`, `ZOD4-MIG-01..07` |
| **SEC-06** | Security | Parameterized SQLite statements (`?`) + `escapeLikePattern` (`ESCAPE '\\'`) + static `CASE` sorting | `INJ-01`, `REM-04`, `P6-CD-LAB-04` |
| **SEC-07** | Security | React 19 JSX contextual encoding (`0` `dangerouslySetInnerHTML`) + Helmet CSP (`script-src 'self'`) | `HEAD-01`, `REM-03`, `P6-CTRL-BROWSER` |
| **SEC-08** | Security | Append-only `audit_events` & `complaint_status_history` protected by SQLite `ABORT` triggers | `AUD-04`, `ERR-01` |

### 2.2 Application Modules and Guarding Controls
Table 2 maps each functional module of CampusDesk to its API routes and the server-side middleware and repository predicates that guard it.

**Table 2: CampusDesk application modules and guarding server-side controls**

| Module | Primary Routes | Purpose | Server-Side Guarding Controls |
| :--- | :--- | :--- | :--- |
| **Authentication & Sessions** | `POST /api/auth/login`<br>`POST /api/auth/logout`<br>`GET /api/auth/session`, `/api/me`<br>`GET /api/auth/csrf` | Sign-in, session rotation, CSRF token derivation, logout revocation | `LoginRateLimiter` (`5` email+IP / `20` IP per `60s`), `loginSchema.strict()`, `verifyDummyPassword`, `authenticate`, `csrf` |
| **Student Grievance Portal** | `POST /api/complaints`<br>`GET /api/complaints`<br>`GET /api/complaints/:id`<br>`PATCH /api/complaints/:id/status` | Submit grievances, list/search own tickets, view timeline, close/reopen resolved tickets | `requireStudent` (on create), `rejectAdminRoutine`, `findScopedComplaintRow` (`WHERE c.created_by = ?`), `canRoleRequestTargetStatus`, 7-day reopen check |
| **Faculty Resolution Queue** | `GET /api/complaints`<br>`GET /api/complaints/:id`<br>`POST /api/complaints/:id/comments`<br>`PATCH /api/complaints/:id/status` | View assigned tickets, post public replies or `internal_staff` notes, transition `in_progress`/`resolved` | `findScopedComplaintRow` (`WHERE c.assigned_to = ? AND c.department_id = ?`), mandatory public comment check before `resolved` |
| **HOD Department Triage** | `GET /api/hod/metrics`<br>`GET /api/hod/faculty`<br>`PATCH /api/complaints/:id`<br>`POST /api/complaints/:id/assign` | Department queue metrics, triage metadata update, assign active same-dept faculty | `requireHod`, `findScopedComplaintRow` (`WHERE c.department_id = ?`), `findDepartmentUserForAssignment`, `runInImmediateTransaction` |
| **Notifications & Directories** | `GET /api/notifications`<br>`PATCH /api/notifications/:id/read`<br>`GET /api/departments`, `/api/categories` | Personal workflow alerts and active department/category lookups | `authenticate`, `WHERE user_id = ?` notification scoping |
| **Administration & Audit** | `GET/POST/PATCH /api/admin/users`<br>`GET/POST/PATCH /api/admin/departments`<br>`GET /api/admin/audit-events`<br>`GET /api/admin/support/complaints/:id` | User/role provisioning, directory config, append-only audit log viewer, audited support reads | `requireAdmin`, `supportAccessEnabled` check + mandatory `reason` query + fail-closed `ADMIN_SUPPORT_COMPLAINT_VIEWED` audit write |
| **Isolated Vulnerability Lab** | `GET /lab`<br>`/lab/api/auth/login`<br>`/lab/api/complaints/*`<br>`GET /lab/complaints/:id/view` | Opt-in educational reproduction of `CD-LAB-01` through `CD-LAB-05` on `:4001` | `loadLabConfig` fail-closed gate (`CAMPUSDESK_LAB_MODE=true`, `NODE_ENV in ['development','test']`, `HOST === '127.0.0.1'`); `404` on Secure API |

### 2.4 Users, Roles, Synthetic Accounts and Scope of Access
CampusDesk enforces strict separation of duties across four roles (plus an explicit `support_access_enabled` administrative sub-capability), summarized in Table 3.

**Table 3: Institutional roles, synthetic demonstration accounts, and scope of access**

| Role | Synthetic Demo Account(s) | Dept. | Scope of Permitted Access & Enforced Restrictions |
| :--- | :--- | :---: | :--- |
| **Student** | `student1@campus.edu` (Alex Rivera)<br>`student2@campus.edu` (Maya Lin)<br>`student3@campus.edu` (Rohan Mehta) | CSE<br>CSE<br>ECE | Submit complaints; read/comment on **own** complaints only (`created_by = user.id`); close or reopen own resolved tickets (`<= 7` days). **Denied:** peer complaints (`404`), `internal_staff` notes (filtered out), assignment (`403`), admin routes (`403`). |
| **Faculty** | `faculty1@campus.edu` (Dr. Priya Nair)<br>`faculty2@campus.edu` (Prof. Vikram Rao)<br>`faculty3@campus.edu` (Dr. Elena Vance) | CSE<br>ECE<br>CSE | Read/comment on complaints **assigned to them** in their department (`assigned_to = user.id AND department_id = user.departmentId`); post `student_visible` or `internal_staff` notes; transition `assigned -> in_progress -> resolved`. **Denied:** unassigned/peer tickets (`404`), `/assign` (`403`). |
| **Head of Department (HOD)** | `hod.cse@campus.edu` (Dr. Kavita Sharma)<br>`hod.ece@campus.edu` (Dr. Suresh Iyer) | CSE<br>ECE | Read/triage **all** complaints in own department (`department_id = user.departmentId`), including `internal_staff` notes; update priority/category; assign active faculty in same department; view department metrics. **Denied:** other departments (`404`), global admin routes (`403`). |
| **Administrator (Standard)** | `admin@campus.edu` (System Administrator) | Global (`NULL`) | Manage users, roles, departments, categories; view aggregate system counts and `audit_events`. **Denied:** routine `/api/complaints` access (`403 SUPPORT_ACCESS_REQUIRED`), support reads (`support_access_enabled = 0`), ticket assignment/mutations. |
| **Administrator (Support)** | `admin.support@campus.edu` (Support Administrator) | Global (`NULL`) | Holds `support_access_enabled = 1`; may perform read-only support inspection via `/api/admin/support/complaints` only when supplying a mandatory `reason` (`>= 8` chars) recorded fail-closed in `audit_events`. |
| **Suspended Accounts** | `inactive.student@campus.edu`<br>`inactive.faculty@campus.edu` | CSE<br>CSE | `is_active = 0`; login rejected with uniform `401` (`verifyDummyPassword` executed); existing sessions immediately rejected by `authenticate` middleware. |

### 2.5 Critical Asset Register with CIA Ratings
Table 4 rates the critical assets protected by CampusDesk for Confidentiality (`C`), Integrity (`I`), and Availability (`A`) as High (`H`), Medium (`M`), or Low (`L`).

**Table 4: Critical asset register with Confidentiality, Integrity, and Availability ratings**

| Asset | Category | Security Significance | C | I | A |
| :--- | :--- | :--- | :---: | :---: | :---: |
| **Grievance narratives (`complaints.subject`, `description`)** | Application Data | Contains confidential student academic, facility, or personal grievances; primary target of BOLA (`CD-LAB-01`), XSS (`CD-LAB-03`), and SQLi (`CD-LAB-04`). | **H** | **H** | **M** |
| **Internal staff deliberation notes (`internal_staff` comments)** | Application Data | Confidential faculty/HOD triage notes that must never be exposed to students (`COMP-03`). | **H** | **H** | **M** |
| **Workflow assignment & status (`assigned_to`, `status`)** | Workflow State | Drives departmental accountability and SLA resolution; primary target of BFLA (`CD-LAB-02`). | **M** | **H** | **H** |
| **User credentials (`users.password_hash`)** | Identity Secret | Versioned salted `scrypt` hashes; compromise grants role impersonation. Never projected in API responses. | **H** | **H** | **M** |
| **Session digests & CSRF secrets (`sessions.token_hash`, `csrf_secret`)** | Bearer Identity | SHA-256 hashed 256-bit session tokens and per-session HMAC secrets; raw token exists only in `HttpOnly` cookie. | **H** | **H** | **M** |
| **Append-only security audit log (`audit_events`)** | Governance Evidence | Forensically tracks logins, failures, rate limits, denials, assignments, and admin support reads; protected by SQLite `ABORT` triggers. | **M** | **H** | **M** |
| **Role & department assignments (`users.role`, `department_id`)** | Authorization Config | Defines RBAC and ABAC boundaries; tampering escalates privilege. Enforced by SQLite `CHECK` constraints and `.strict()` schemas. | **M** | **H** | **M** |

---

### 2.6 Core Use Cases and Running Application Walkthrough
Figures 2 through 12 showcase genuine screenshots captured via Playwright Chromium (`1280x800` viewport) from the running secure CampusDesk application (`http://127.0.0.1:5173` backed by `http://127.0.0.1:4000`), demonstrating the four institutional role journeys.

![Figure 2: Secure application login screen](../evidence/screenshots/01-login-screen.png)  
**Figure 2: Secure application login screen (`evidence/screenshots/01-login-screen.png`).** Displays the **Secure Mode** indicator badge, institutional email and password fields, and WCAG-compliant labels. All authentication requests post to `POST /api/auth/login` under sliding-window rate-limit protection (`CD-LAB-05` defense).

![Figure 3: Student dashboard](../evidence/screenshots/02-student-dashboard.png)  
**Figure 3: Student dashboard (`evidence/screenshots/02-student-dashboard.png`).** Logged in as `student1@campus.edu` (Alex Rivera, CSE). Lists only complaints where `created_by` matches the authenticated student (`CD-LAB-01` object-level scoping), along with parameterized search and filter controls (`CD-LAB-04` defense).

![Figure 4: Student new grievance submission form](../evidence/screenshots/03-student-complaint-submission.png)  
**Figure 4: Student new grievance submission form (`evidence/screenshots/03-student-complaint-submission.png`).** Allows a student to submit a grievance selecting Department, Category, Priority, Subject, and Description. Validated on the server by `createComplaintSchema.strict()` and protected by per-session `X-CSRF-Token`.

![Figure 5: Student complaint tracking and detail view](../evidence/screenshots/04-student-complaint-details.png)  
**Figure 5: Student complaint tracking and detail view (`evidence/screenshots/04-student-complaint-details.png`).** Shows the generated sequential ticket reference (`CD-2026-XXXX`), current workflow badge, grievance description rendered via React JSX contextual escaping (`CD-LAB-03` defense), public comments, and immutable status history.

![Figure 6: Faculty assigned complaint dashboard](../evidence/screenshots/05-faculty-dashboard.png)  
**Figure 6: Faculty assigned complaint dashboard (`evidence/screenshots/05-faculty-dashboard.png`).** Logged in as `faculty1@campus.edu` (Dr. Priya Nair, CSE). Enforces `WHERE c.assigned_to = ? AND c.department_id = ?` so faculty see only tickets explicitly assigned to them within their department.

![Figure 7: Faculty complaint response and status transition view](../evidence/screenshots/06-faculty-complaint-response.png)  
**Figure 7: Faculty complaint response and status transition view (`evidence/screenshots/06-faculty-complaint-response.png`).** Enables assigned faculty to record `internal_staff` notes (hidden from students) or `student_visible` replies and transition ticket status (`assigned -> in_progress -> resolved`).

![Figure 8: HOD department oversight dashboard](../evidence/screenshots/07-hod-dashboard.png)  
**Figure 8: HOD department oversight dashboard (`evidence/screenshots/07-hod-dashboard.png`).** Logged in as `hod.cse@campus.edu` (Dr. Kavita Sharma, CSE). Displays department-wide metrics and all CSE grievances (`WHERE c.department_id = ?`) while isolating ECE, Facilities, and IT records.

![Figure 9: HOD faculty assignment interface](../evidence/screenshots/08-hod-faculty-assignment.png)  
**Figure 9: HOD faculty assignment interface (`evidence/screenshots/08-hod-faculty-assignment.png`).** Shows the HOD-only triage and faculty assignment panel (`POST /api/complaints/:id/assign`), guarded on the server by `requireHod` middleware and atomic department validation (`CD-LAB-02` BFLA defense).

![Figure 10: Administrator governance and metrics dashboard](../evidence/screenshots/09-admin-dashboard.png)  
**Figure 10: Administrator governance and metrics dashboard (`evidence/screenshots/09-admin-dashboard.png`).** Logged in as `admin@campus.edu`. Displays system-wide aggregate counts without exposing routine student grievance narratives (`createRejectAdminRoutineComplaintsMiddleware`).

![Figure 11: Administrator user and role management view](../evidence/screenshots/10-admin-user-management.png)  
**Figure 11: Administrator user and role management view (`evidence/screenshots/10-admin-user-management.png`).** Guarded by `requireAdmin` (`GET/POST/PATCH /api/admin/users`), enforcing role/department invariants and recording every administrative mutation in `audit_events`.

![Figure 12: Administrator append-only security audit log viewer](../evidence/screenshots/11-admin-audit-logs.png)  
**Figure 12: Administrator append-only security audit log viewer (`evidence/screenshots/11-admin-audit-logs.png`).** Displays immutable `audit_events` rows (`AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `RATE_LIMIT_TRIGGERED`, `COMPLAINT_ASSIGNED`, `UNAUTHORIZED_ACCESS_DENIED`) with `requestId` correlation and minimized metadata.

<div style="page-break-after: always;"></div>

---

## 3. SYSTEM ARCHITECTURE AND TECHNOLOGY STACK

### 3.1 Technology Stack and Security Relevance
CampusDesk is organized as an npm workspace monorepo (`apps/web`, `apps/api`, `packages/shared`) with zero unnecessary third-party dependencies. Table 5 details each component and its role in the security posture.

**Table 5: Technology stack and security relevance of each workspace dependency**

| Layer | Package / Technology | Verified Version | Role and Security Relevance |
| :--- | :--- | :---: | :--- |
| **Runtime & Crypto** | Node.js (`node:crypto`, `node:test`) | `v24.14.1` | Native async `scrypt`, `timingSafeEqual`, `randomBytes`, `createHmac`, and built-in test runner; zero external crypto libraries |
| **Language** | TypeScript | `^5.8.0` | Strict static typing across all workspaces (`tsc --noEmit`) |
| **Frontend SPA** | React / React DOM / Vite | `^19.1.0` / `^6.2.0` (`6.4.6`) | Automatic JSX contextual text escaping neutralizes Stored XSS; role-aware routing is UX-only |
| **Backend API** | Express | `^5.1.0` | Layered middleware pipeline, route-level RBAC, centralized fail-secure error handler |
| **HTTP Headers** | Helmet | `^8.1.0` | Enforces restrictive CSP (`script-src 'self'`), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` |
| **Schema Validation** | Zod (`@campusdesk/shared`) | `4.6.7` | Patched Zod 4 (resolving `GHSA-mrhx-c7xc-m3w5`); `.strict()` rejects unknown fields (mass assignment); RFC 4122 UUIDv4 validation |
| **Database Engine** | SQLite 3 / `better-sqlite3` | `^13.2.0` | Synchronous prepared statements (`?` binding only), `WAL` mode, `foreign_keys = ON`, `BEGIN IMMEDIATE` transactions, `ABORT` triggers |
| **E2E & A11y Testing** | `@playwright/test` / `@axe-core/playwright` | `^1.52.0` / `^4.10.0` | Automated Chromium E2E role journeys, DOM/console XSS inspection, and visual evidence capture |

---

### 3.2 Layered System Architecture and Data Flows (`F1`–`F6`)
Figure 1 illustrates CampusDesk's five architectural layers—**Users**, **Browser SPA**, **Express 5 Security & Service Layer**, **SQLite Data Tier**, and **Isolated Lab Subsystem**—along with the numbered data flows `F1` through `F6` detailed in Table 6.

```mermaid
flowchart TB
  subgraph Users["1. INSTITUTIONAL USERS (Loopback 127.0.0.1)"]
    U1["Student<br/>(student1, student2)"]
    U2["Faculty<br/>(faculty1, faculty2)"]
    U3["Head of Department<br/>(hod.cse, hod.ece)"]
    U4["Administrator<br/>(admin, admin.support)"]
  end

  subgraph Browser["2. BROWSER CLIENT — React 19 SPA (apps/web :5173)"]
    SPA["React 19 Components<br/>Contextual JSX Text Encoding<br/>(0 dangerouslySetInnerHTML)"]
    ApiClient["API Client (fetch)<br/>Attaches X-CSRF-Token on POST/PATCH"]
    CookieJar["Browser Cookie Jar<br/>campusdesk_session (HttpOnly, SameSite=Strict)"]
    SPA --> ApiClient
  end

  subgraph TrustBoundary["--- SERVER TRUST BOUNDARY (127.0.0.1:4000) ---"]
    direction TB
    MW["3A. Global Security Middleware<br/>RequestId -> Helmet CSP/Headers -> Origin/CORS Allowlist -> 100KB Body Cap -> LoginRateLimiter -> Session Auth -> HMAC CSRF Guard"]
    Routes["3B. Route & Validation Layer<br/>requireRole / rejectAdminRoutine + validateUuidParam + Zod 4.6.7 .strict() Schemas"]
    Services["3C. Domain Services & Scoped Repositories<br/>runInImmediateTransaction + findScopedComplaintRow (SQL Ownership/Dept Scope) + State Machine"]
    MW --> Routes --> Services
  end

  subgraph DataTier["4. SECURE SQLITE DATA TIER (data/campusdesk-secure.db)"]
    SecDB[("SQLite 3 (WAL, FK=ON)<br/>9 Tables + Append-Only ABORT Triggers<br/>Parameterized Prepared Statements Only")]
  end

  subgraph IsolatedLab["5. OPT-IN ISOLATED VULNERABILITY LAB (127.0.0.1:4001 — CAMPUSDESK_LAB_MODE=true)"]
    LabSrv["Lab Express Server (lab/vulnerable/)<br/>CD-LAB-01..05 Routes & Unencoded HTML View<br/>Cookie: campusdesk_lab_session"]
    LabDB[("Separate Lab SQLite DB<br/>(data/campusdesk-lab.db)")]
    LabSrv -->|"F6"| LabDB
  end

  Users -->|"UI Interaction"| SPA
  ApiClient <-->|"F1: JSON + Cookie + X-CSRF-Token"| MW
  MW <-->|"F2: SHA-256 Session Lookup & Audit"| SecDB
  Services <-->|"F3: Scoped Parameterized SQL"| SecDB
  Services -->|"F4: Append-Only Audit Events"| SecDB
  Users -.->|"F5: Opt-In Demo (:4001/lab)"| LabSrv
```
**Figure 1: Layered architecture of CampusDesk with trust boundaries and data flows `F1`–`F6`.**

**Table 6: Architectural data flows `F1`–`F6` and boundary protections**

| Flow | Source -> Destination | Data Carried | Enforced Boundary Protection |
| :---: | :--- | :--- | :--- |
| **F1** | Browser SPA `<->` Secure API (`:4000`) | JSON requests/responses, `campusdesk_session` cookie, `X-CSRF-Token` header | Loopback bind (`127.0.0.1`), `Origin` allowlist, `100kb` body limit (`413`), `HttpOnly; SameSite=Strict` cookie, constant-time HMAC CSRF check, Helmet CSP & `nosniff` |
| **F2** | Auth Middleware `<->` Secure SQLite DB | SHA-256 digest of session token (`token_hash`), user active/role claims, `last_seen_at` | Parameterized lookup; 256-bit raw token never stored in DB; 30m idle & 8h absolute expiry; 60s write throttle on `last_seen_at` |
| **F3** | Domain Services `<->` Secure SQLite DB | Complaint, comment, status history, notification, user, and directory rows | SQL-embedded ownership (`created_by`) and department (`department_id`) predicates; `escapeLikePattern` (`ESCAPE '\\'`); allow-listed `CASE` sorting; `BEGIN IMMEDIATE` transactions |
| **F4** | Middleware / Services `->` `audit_events` | Actor ID, action enum, target type/ID, `requestId`, outcome, minimized JSON metadata | SQLite `BEFORE UPDATE` & `BEFORE DELETE` triggers raise `ABORT`; email SHA-256 prefixes logged instead of plaintext credentials |
| **F5** | Evaluator Browser `<->` Isolated Lab (`:4001`) | Synthetic lab demonstration requests (`/lab`, `/lab/api/*`, `/lab/complaints/:id/view`) | Refuses startup unless `CAMPUSDESK_LAB_MODE=true`, `NODE_ENV in ['development','test']`, and `HOST === '127.0.0.1'`; separate cookie `campusdesk_lab_session` |
| **F6** | Lab Server `<->` Lab SQLite DB | Synthetic lab records (`CD-LAB-01..05`) | Dedicated `data/campusdesk-lab.db`; `CD-LAB-04` restricted to single-statement `db.prepare().all()` (`db.exec()` forbidden) and `LIMIT 5` |

---

### 3.3 Frontend, Backend, API and Database Request Pipeline
Figure 13 details the exact order of execution inside the Express 5 request pipeline (`apps/api/src/app.ts`). Ordering is security-critical: request-size, origin, session, and CSRF guards execute *before* route handlers or schema parsers, ensuring forged or unauthenticated requests are rejected before touching business logic.

```mermaid
flowchart TD
  Req(["Incoming HTTP Request to 127.0.0.1:4000/api/*"])
  Step1["1. requestIdMiddleware & securityHeadersMiddleware (Helmet CSP, nosniff, DENY)"]
  Step2{"2. originAndCorsMiddleware<br/>Origin in ALLOWED_ORIGINS?"}
  ErrOrigin["403 FORBIDDEN (ORIGIN_NOT_ALLOWED)"]
  Step3{"3. bodyAndContentTypeMiddleware<br/>Valid JSON & <= 100 KB?"}
  ErrBody["400 / 413 / 415 Error Envelope"]
  Step4{"4. authenticateMiddleware<br/>Valid SHA-256 session, active user,<br/>not idle (>30m) or abs (>8h) expired?"}
  ErrAuth["401 UNAUTHORIZED"]
  Step5{"5. csrfMiddleware (POST/PATCH/DELETE)<br/>Constant-time HMAC X-CSRF-Token match?"}
  ErrCsrf["403 FORBIDDEN (CSRF_INVALID)"]
  Step6{"6. Role Middleware (requireRole / rejectAdminRoutine)<br/>Caller role permitted?"}
  ErrRole["403 FORBIDDEN + Audit Event"]
  Step7{"7. Zod 4.6.7 Validation<br/>validateUuidParam & validateBody(.strict())"}
  ErrVal["400 INVALID_UUID / VALIDATION_ERROR"]
  Step8{"8. Repository SQL Scoping (findScopedComplaintRow)<br/>Ownership / Department predicate satisfied?"}
  ErrScope["404 NOT_FOUND (Existence hidden)"]
  Step9["9. runInImmediateTransaction: Mutate DB + Status History + Notification + Audit Event"]
  Res(["Sanitized JSON Response Envelope + X-Request-Id"])

  Req --> Step1 --> Step2
  Step2 -- No --> ErrOrigin
  Step2 -- Yes --> Step3
  Step3 -- No --> ErrBody
  Step3 -- Yes --> Step4
  Step4 -- No --> ErrAuth
  Step4 -- Yes --> Step5
  Step5 -- No --> ErrCsrf
  Step5 -- Yes --> Step6
  Step6 -- No --> ErrRole
  Step6 -- Yes --> Step7
  Step7 -- No --> ErrVal
  Step7 -- Yes --> Step8
  Step8 -- No --> ErrScope
  Step8 -- Yes --> Step9 --> Res
```
**Figure 13: Layered Express 5 request pipeline and middleware decision flow (`apps/api/src/app.ts`).**

---

### 3.4 Complaint Lifecycle State Machine
Figure 14 shows the seven-state complaint lifecycle enforced in `packages/shared/src/constants/stateMachine.ts` and `apps/api/src/modules/complaints/service.ts`. Direct transition to `assigned` via `PATCH /status` is explicitly blocked (`409 INVALID_STATE_TRANSITION`), forcing assignments through the HOD-guarded `POST /api/complaints/:id/assign` transaction. Furthermore, transitioning to `resolved` requires at least one prior `student_visible` staff comment, and student reopening (`resolved -> reopened`) is permitted only within a strict 7-day window from `resolved_at`.

```mermaid
stateDiagram-v2
  [*] --> submitted: Student (POST /api/complaints)
  submitted --> triaged: HOD (PATCH /status)
  submitted --> assigned: HOD (POST /assign)
  triaged --> assigned: HOD (POST /assign)
  assigned --> in_progress: Assigned Faculty / HOD
  in_progress --> resolved: Assigned Faculty / HOD (requires prior student_visible comment)
  resolved --> closed: Student (owner) / HOD (terminal state)
  resolved --> reopened: Student (owner, <= 7 days from resolved_at) / HOD
  reopened --> assigned: HOD (POST /assign)
  reopened --> in_progress: Assigned Faculty / HOD
  closed --> [*]
```
**Figure 14: CampusDesk 7-state complaint lifecycle state machine (`packages/shared`).**

---

### 3.5 Secure Application Build vs. Isolated Vulnerability Lab Build
Unlike applications that scatter `if (labMode)` conditionals inside production controllers, CampusDesk enforces **physical module, port, database, cookie, and secret isolation** between the secure application and the vulnerability lab, as shown in Figure 15 and Table 7.

```mermaid
flowchart LR
  subgraph SecureZone["SECURE PRODUCTION BUILD (Default)"]
    direction TB
    S_Env["Env: CAMPUSDESK_LAB_MODE=false<br/>HOST=127.0.0.1"]
    S_Web["React 19 SPA<br/>http://127.0.0.1:5173"]
    S_Api["Express 5 Secure API<br/>http://127.0.0.1:4000<br/>Cookie: campusdesk_session<br/>Secret: CAMPUSDESK_SECURE_SECRET"]
    S_DB[("data/campusdesk-secure.db")]
    S_Env --> S_Web --> S_Api --> S_DB
  end

  subgraph Barrier["HARD ARCHITECTURAL BARRIER"]
    B1["1. Zero cross-imports (apps/* never imports lab/*)<br/>2. /lab/* returns 404 on :4000<br/>3. Separate SQLite files & handles<br/>4. Separate cookie names & secrets<br/>5. Fail-closed loadLabConfig() startup gate"]
  end

  subgraph LabZone["ISOLATED VULNERABILITY LAB (Opt-In Only)"]
    direction TB
    L_Env["Gate: CAMPUSDESK_LAB_MODE=true<br/>NODE_ENV in ['development','test']<br/>HOST === '127.0.0.1'"]
    L_Api["Lab Express Server (lab/vulnerable/)<br/>http://127.0.0.1:4001/lab<br/>Cookie: campusdesk_lab_session<br/>Secret: CAMPUSDESK_LAB_SECRET"]
    L_DB[("data/campusdesk-lab.db")]
    L_Env --> L_Api --> L_DB
  end

  SecureZone --- Barrier --- LabZone
```
**Figure 15: Architectural isolation between the Secure Build (`:5173`/`:4000`) and Lab Build (`:4001`).**

**Table 7: Comparison of Secure Application Build vs. Isolated Vulnerability Lab Build**

| Architectural Dimension | Hardened Secure Build (Default) | Isolated Vulnerability Lab Build (Opt-In) |
| :--- | :--- | :--- |
| **Source Code Directory** | `apps/api/src/`, `apps/web/src/`, `packages/shared/src/` | `lab/vulnerable/` (`api/`, `routes/`, `ui/`, `web/`, `seed/`) |
| **Network Binding** | `127.0.0.1:5173` (Web) & `127.0.0.1:4000` (API) | `127.0.0.1:4001` (refuses `0.0.0.0`, `localhost`, or LAN IPs) |
| **Activation Gate** | Default (`CAMPUSDESK_LAB_MODE=false`) | Requires `CAMPUSDESK_LAB_MODE=true` AND `NODE_ENV in ['development','test']` |
| **Production Behavior** | Runs normally when properly configured | Throws `[LAB FATAL]` and refuses startup if `NODE_ENV=production` |
| **SQLite Database File** | `data/campusdesk-secure.db` | `data/campusdesk-lab.db` |
| **Session Cookie & Secret** | `campusdesk_session` (`CAMPUSDESK_SECURE_SECRET`) | `campusdesk_lab_session` (`CAMPUSDESK_LAB_SECRET`) |
| **`/lab/*` Route Exposure** | Not mounted (`GET /lab/api/*` returns `404 NOT_FOUND`) | Mounted under `/lab` and `/lab/api/*` on port `4001` only |

<div style="page-break-after: always;"></div>

---

## 4. DATABASE DESIGN AND INTEGRITY CONTROLS

### 4.1 Nine-Table Relational Data Model
Both `data/campusdesk-secure.db` and `data/campusdesk-lab.db` implement the authoritative nine-table relational schema defined in `database/migrations/001_initial_schema.sql`. Figure 16 groups the schema into four functional domains—**Identity & Sessions**, **Organizational Directory**, **Core Grievance Workflow**, and **Immutable Governance & Alerts**—and Table 8 summarises each table's constraints and security role.

```mermaid
erDiagram
  departments ||--o{ users : "employs (faculty/hod/student)"
  departments ||--o{ complaints : "receives (department_id)"
  complaint_categories ||--o{ complaints : "classifies (category_id)"
  users ||--o{ sessions : "authenticates (user_id)"
  users ||--o{ complaints : "submits (created_by)"
  users ||--o{ complaints : "assigned (assigned_to)"
  complaints ||--o{ complaint_comments : "has (complaint_id)"
  users ||--o{ complaint_comments : "authors (author_id)"
  complaints ||--o{ complaint_status_history : "tracks (complaint_id)"
  users ||--o{ complaint_status_history : "transitions (changed_by)"
  users ||--o{ notifications : "receives (user_id)"
  users ||--o{ audit_events : "triggers (actor_user_id)"

  departments {
    TEXT id PK "UUIDv4"
    TEXT code UK "CHECK uppercase 2..16"
    TEXT name "NOT NULL"
    INTEGER is_active "0 or 1"
  }
  users {
    TEXT id PK "UUIDv4"
    TEXT email UK "Normalized lowercase"
    TEXT password_hash "scrypt$16384$8$1$salt$hash"
    TEXT role "CHECK student|faculty|hod|admin"
    TEXT department_id FK "CHECK NULL iff admin"
    INTEGER is_active "0 or 1"
    INTEGER support_access_enabled "CHECK 1 only if admin"
  }
  sessions {
    TEXT id PK "UUIDv4"
    TEXT user_id FK "ON DELETE RESTRICT"
    TEXT token_hash UK "SHA-256(256-bit token)"
    TEXT csrf_secret "256-bit random hex"
    TEXT expires_at "8h absolute cap"
    TEXT last_seen_at "30m idle window"
    TEXT revoked_at "NULL if active"
  }
  complaints {
    TEXT id PK "UUIDv4"
    TEXT ticket_ref UK "CD-YYYY-NNNN"
    TEXT created_by FK "Student owner"
    TEXT department_id FK "Target department"
    TEXT category_id FK "Grievance category"
    TEXT assigned_to FK "Assigned faculty (nullable)"
    TEXT priority "low|standard|high|urgent"
    TEXT status "7-state CHECK enum"
  }
  complaint_comments {
    TEXT id PK "UUIDv4"
    TEXT complaint_id FK "Parent complaint"
    TEXT author_id FK "Comment author"
    TEXT visibility "student_visible|internal_staff"
    TEXT body "Plain text 1..4000 chars"
  }
  complaint_status_history {
    TEXT id PK "UUIDv4 (Append-Only Trigger)"
    TEXT complaint_id FK "Parent complaint"
    TEXT old_status "Nullable on creation"
    TEXT new_status "Target status"
    TEXT reason "Optional/mandatory note"
  }
  audit_events {
    TEXT id PK "UUIDv4 (Append-Only Trigger)"
    TEXT actor_user_id FK "Nullable on failed login"
    TEXT action "Canonical action enum"
    TEXT outcome "SUCCESS|FAILURE|DENIED"
    TEXT request_id "X-Request-Id correlation"
    TEXT metadata_minimized "Sanitized JSON (no secrets)"
  }
```
**Figure 16: Nine-table SQLite relational data model grouped by security domain (`database/migrations/001_initial_schema.sql`).**

**Table 8: Nine-table SQLite relational schema, constraints, and security purpose**

| # | Table Name | Primary & Unique Keys | Enforced SQL `CHECK` & Foreign-Key Invariants | Security Purpose |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `departments` | `id` (PK), `code` (UNIQUE) | `code = UPPER(code)`, `is_active IN (0,1)`, `ON DELETE RESTRICT` | Anchors department-level ABAC isolation (`CSE`, `ECE`, `FAC`, `IT`) |
| 2 | `users` | `id` (PK), `email` (UNIQUE) | `role IN ('student','faculty','hod','admin')`; cross-field `CHECK` that `admin` has `department_id IS NULL` and non-admins have `department_id IS NOT NULL` and `support_access_enabled = 0` | Prevents privilege/tenant misconfiguration at the database engine level |
| 3 | `sessions` | `id` (PK), `token_hash` (UNIQUE) | `length(token_hash) = 64`; `user_id REFERENCES users(id) ON DELETE RESTRICT` | Stores only SHA-256 session digests and per-session `csrf_secret` |
| 4 | `complaint_categories` | `id` (PK), `name` (UNIQUE) | `is_active IN (0,1)`, `ON DELETE RESTRICT` | Restricts complaint intake to approved service categories |
| 5 | `complaints` | `id` (PK), `ticket_ref` (UNIQUE) | `priority IN ('low','standard','high','urgent')`; `status` in 7-state enum; FKs `created_by`, `department_id`, `category_id`, `assigned_to` (`ON DELETE RESTRICT`) | Enforces object ownership (`created_by`) and department/faculty scoping |
| 6 | `complaint_comments` | `id` (PK) | `visibility IN ('student_visible','internal_staff')` | Separates public replies from confidential staff triage notes |
| 7 | `complaint_status_history` | `id` (PK) | Protected by `trg_status_history_no_update` and `trg_status_history_no_delete` (`RAISE(ABORT, ...)`) | Guarantees an immutable workflow transition timeline |
| 8 | `notifications` | `id` (PK) | `is_read IN (0,1)`, `user_id REFERENCES users(id)` | Scopes alerts strictly to the recipient user (`WHERE user_id = ?`) |
| 9 | `audit_events` | `id` (PK) | `outcome IN ('SUCCESS','FAILURE','DENIED')`; protected by `trg_audit_events_no_update` and `trg_audit_events_no_delete` (`RAISE(ABORT, ...)`) | Provides a tamper-evident, append-only security audit trail |

---

### 4.2 Connection PRAGMAs, Append-Only Triggers and Atomic Transactions
Every SQLite connection opened by `openDatabase()` in `apps/api/src/db/connection.ts` immediately executes three mandatory PRAGMAs and wraps multi-statement mutations inside `BEGIN IMMEDIATE` transactions, as shown in Listing 1.

*Listing 1: Mandatory SQLite PRAGMAs, append-only triggers, and `BEGIN IMMEDIATE` transaction wrapper (`apps/api/src/db/connection.ts` & `database/migrations/001_initial_schema.sql`)*
```typescript
// apps/api/src/db/connection.ts
export function openDatabase(dbPath: string): DatabaseHandle {
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  return db;
}

export function runInImmediateTransaction<T>(db: DatabaseHandle, fn: () => T): T {
  const tx = db.transaction(fn);
  return tx.immediate(); // Acquires write lock upfront; rolls back all tables on any error
}
```
```sql
-- database/migrations/001_initial_schema.sql (Append-only immutability triggers)
CREATE TRIGGER IF NOT EXISTS trg_audit_events_no_update
BEFORE UPDATE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only: UPDATE is prohibited');
END;

CREATE TRIGGER IF NOT EXISTS trg_audit_events_no_delete
BEFORE DELETE ON audit_events
BEGIN
  SELECT RAISE(ABORT, 'audit_events is append-only: DELETE is prohibited');
END;
```

Unit tests `DB-01`, `DB-02`, and `AUD-04` (`tests/unit/db-integrity.test.ts`) verify that `UPDATE` or `DELETE` against `audit_events` or `complaint_status_history` aborts at the SQLite engine level, mid-transaction failures leave zero partial rows, and sequential `CD-<YYYY>-<NNNN>` ticket references are generated without `UNIQUE` collisions.

<div style="page-break-after: always;"></div>

---

## 5. SECURE APPLICATION IMPLEMENTATION

Table 9 summarises the nine secure design principles built into CampusDesk and where each principle is enforced in the source tree.

**Table 9: Secure design principles and where they appear in the CampusDesk codebase**

| Design Principle | Architectural Decision in CampusDesk | Source Code Location |
| :--- | :--- | :--- |
| **Defense in Depth** | Independent layers: Helmet CSP, Origin allowlist, `100kb` body cap, rate limiter, SHA-256 session auth, HMAC CSRF, route RBAC, Zod `.strict()`, SQL scoping, and React JSX encoding | `apps/api/src/app.ts`, `apps/api/src/middleware/*`, `apps/web/src/*` |
| **Deny by Default** | Every `/api/*` endpoint (except `/api/health` and `/api/auth/login`) requires an active session and explicit role/scope match | `apps/api/src/middleware/authenticate.ts`, `authorize.ts` |
| **Least Privilege & Separation of Duties** | Administrators manage users/directories/audits but are blocked (`403`) from routine `/api/complaints` reads and cannot assign or close tickets | `createRejectAdminRoutineComplaintsMiddleware` in `authorize.ts` |
| **Complete Mediation** | Every request re-Loads user active status, role, and department from SQLite; UI route guards are treated as cosmetic convenience only | `apps/api/src/db/authRepo.ts`, `complaintRepo.ts` |
| **Fail Securely & No Enumeration Oracles** | Foreign or out-of-department complaint IDs return `404 NOT_FOUND` (never `403`), and unexpected errors return generic `500 INTERNAL_ERROR` with `requestId` | `apps/api/src/db/complaintRepo.ts`, `errorHandler.ts` |
| **Server-Side Revocable State** | Opaque 256-bit server-side sessions (SHA-256 hashed in DB) instead of stateless JWTs; logout and suspension take effect immediately | `apps/api/src/utils/tokens.ts`, `modules/auth/routes.ts` |
| **Strict Boundary Validation** | All path UUIDs, query filters, and JSON bodies are validated by `zod@4.6.7` `.strict()` schemas before service execution | `packages/shared/src/schemas/*`, `validate.ts` |
| **Physical Lab Containment** | Vulnerable routes reside strictly in `lab/vulnerable/` on `:4001` behind `loadLabConfig()`; zero `if (labMode)` branches in `apps/api` or `apps/web` | `lab/vulnerable/config/env.ts`, `api/server.ts` |
| **Tamper-Evident Accountability** | Security events record `requestId` and minimized metadata into `audit_events` protected by SQLite `BEFORE UPDATE/DELETE` `ABORT` triggers | `apps/api/src/db/auditRepo.ts`, `001_initial_schema.sql` |

---

### 5.1 Authentication, Password Policy and Salted Async `scrypt`
Figure 17 illustrates the complete login pipeline (`POST /api/auth/login`). First, `LoginRateLimiter` checks whether the client IP (`maxIpAttempts = 20` per `60s`) or the composite `ip|email` key (`maxEmailIpFailures = 5` per `60s`) has exceeded its threshold, returning `429 RATE_LIMITED` with `Retry-After` if throttled. Next, `loginSchema.strict()` validates and normalizes the email and password.

To eliminate the classic timing side-channel where unknown or suspended accounts return immediately while valid accounts pay the password-hashing cost, CampusDesk **always executes an asynchronous `scrypt` derivation**: if `!user || !user.isActive`, the handler awaits `verifyDummyPassword(password)` against a precomputed dummy `scrypt` hash before returning the exact same `401 INVALID_CREDENTIALS` (`"Invalid email or password."`) envelope. On valid login, any pre-existing session cookie is revoked in SQLite and a fresh 256-bit session token is issued, defeating session fixation.

```mermaid
flowchart TD
  Start(["POST /api/auth/login { email, password }"])
  RL{"1. LoginRateLimiter<br/>IP < 20 and IP|Email failures < 5 in 60s?"}
  Err429["429 RATE_LIMITED + Retry-After header<br/>Audit: RATE_LIMIT_TRIGGERED"]
  Schema{"2. loginSchema.strict() valid?"}
  Err400["400 VALIDATION_ERROR"]
  Lookup["3. Parameterized lookup: findUserForLoginByEmail(db, email)"]
  UserCheck{"4. User exists AND is_active = 1?"}
  Dummy["await verifyDummyPassword(password)<br/>(Executes full async scrypt N=16384,r=8,p=1 + timingSafeEqual)"]
  RealVerify["await verifyPassword(password, user.passwordHash)<br/>(Async scrypt + timingSafeEqual)"]
  PwdOk{"5. Password valid?"}
  RecordFail["rateLimiter.recordFailure(ip, email)<br/>incrementFailedLoginAttempts(db, user.id)<br/>Audit: AUTH_LOGIN_FAILED (emailSha256Prefix)<br/>401 INVALID_CREDENTIALS: 'Invalid email or password.'"]
  Rotate["6. BEGIN IMMEDIATE Transaction:<br/>- Revoke prior campusdesk_session if present (anti-fixation)<br/>- Reset failed_login_attempts = 0<br/>- Store SHA-256(256-bit token) & csrf_secret in sessions<br/>- Audit: AUTH_LOGIN_SUCCESS"]
  Success(["200 OK + Set-Cookie: campusdesk_session (HttpOnly, SameSite=Strict, Path=/) + csrfToken"])

  Start --> RL
  RL -- No --> Err429
  RL -- Yes --> Schema
  Schema -- No --> Err400
  Schema -- Yes --> Lookup --> UserCheck
  UserCheck -- No --> Dummy --> RecordFail
  UserCheck -- Yes --> RealVerify --> PwdOk
  PwdOk -- No --> RecordFail
  PwdOk -- Yes --> Rotate --> Success
```
**Figure 17: Authentication, dummy-hash `scrypt` parity, rate-limiting, and session rotation flow (`apps/api/src/modules/auth/routes.ts`).**

*Listing 2: Asynchronous salted `scrypt` password hashing, constant-time comparison, and dummy-hash verification (`apps/api/src/utils/password.ts`)*
```typescript
// apps/api/src/utils/password.ts
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derivedKey = await scryptAsync(plainPassword, salt, KEY_LEN, {
    N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P, maxmem: 64 * 1024 * 1024,
  });
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parsed = parseStoredHash(storedHash);
  if (!parsed) {
    await verifyDummyPassword(plainPassword);
    return false;
  }
  const derived = await scryptAsync(plainPassword, parsed.salt, KEY_LEN, {
    N: parsed.n, r: parsed.r, p: parsed.p, maxmem: 64 * 1024 * 1024,
  });
  return derived.length === parsed.expectedKey.length &&
         crypto.timingSafeEqual(derived, parsed.expectedKey);
}
```

**Table 10: Authentication, password hashing, session, and rate-limiting controls**

| Control | Implementation in Secure Build | Verification Test IDs |
| :--- | :--- | :--- |
| **Password Policy** | 12–128 characters requiring uppercase, lowercase, digit, and special character (`passwordPolicySchema`) | `INPUT-01`, `ZOD4-MIG-04` |
| **Password Hashing** | Async `node:crypto.scrypt` (`N=16384, r=8, p=1, keylen=64`), 16-byte random salt, `timingSafeEqual` | `AUTH-03 / AUTH-04` unit suite |
| **Enumeration & Timing Defense** | Uniform `401` `"Invalid email or password."` + `verifyDummyPassword` on unknown/inactive email | `AUTH-02..04`, `REM-05`, `P6-CD-LAB-05` |
| **Sliding-Window Rate Limiting** | `LoginRateLimiter`: max `5` failures per `(ip, email)` and max `20` attempts per `ip` within `60s` (`429` + `Retry-After`) | `AUTH-08`, `REM-05`, `P6-CD-LAB-05` |
| **Session Token Storage** | 256-bit random token (`32` bytes); only SHA-256 hex digest (`64` chars) stored in `sessions.token_hash` | `AUTH-03 / AUTH-04`, `DB-01` |
| **Session Rotation & Logout** | Prior session token revoked on re-login (anti-fixation); logout sets `revoked_at` and clears cookie | `AUTH-05..07`, `P6-CTRL-SESS` |
| **Idle & Absolute Expiry** | 30-minute sliding idle timeout (`SESSION_IDLE_TIMEOUT_MS`) and 8-hour absolute cap (`SESSION_ABSOLUTE_TIMEOUT_MS`) | `AUTH-09` unit suite, `P6-CTRL-SESS` |

---

### 5.2 Server-Side Session Management and HMAC CSRF Protection
Session cookies are issued with `HttpOnly`, `SameSite=Strict`, `Path=/`, and `Secure` (when TLS is active). For every state-changing request (`POST`, `PATCH`, `PUT`, `DELETE`), `csrfMiddleware` derives the expected token via `HMAC-SHA256(session.csrf_secret, session.id)` and compares it in constant time (`crypto.timingSafeEqual`) against the `X-CSRF-Token` header, as shown in Listing 3.

*Listing 3: Hardened session cookie options and constant-time HMAC CSRF guard (`apps/api/src/config/security.ts` & `apps/api/src/middleware/csrf.ts`)*
```typescript
// apps/api/src/config/security.ts
export function buildSessionCookieOptions(isTls: boolean) {
  return { httpOnly: true, sameSite: 'strict' as const, path: '/' as const, secure: isTls };
}

// apps/api/src/utils/tokens.ts & middleware/csrf.ts
export function computeCsrfToken(sessionId: string, csrfSecret: string): string {
  return crypto.createHmac('sha256', csrfSecret).update(`csrf:${sessionId}`).digest('hex');
}

export function verifyCsrfTokenConstantTime(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
```

---

### 5.3 Three-Tier Authorization: Function, Department/Object & Comment Scope
Authorization in CampusDesk operates at three distinct tiers, depicted in Figure 18:
1. **Tier 1 — Function-Level RBAC:** Route middleware (`requireStudent`, `requireHod`, `requireAdmin`, `rejectAdminRoutine`) verifies whether the caller's server-loaded role may invoke the endpoint (`403 FORBIDDEN` otherwise).
2. **Tier 2 — Object & Department SQL Scoping:** `findScopedComplaintRow` and `listScopedComplaints` embed role-specific ownership predicates directly into the SQL `WHERE` clause (`created_by = ?` for students; `assigned_to = ? AND department_id = ?` for faculty; `department_id = ?` for HODs). If a record exists but belongs to another student or department, the query returns `undefined` and the API responds with `404 NOT_FOUND` (`"Complaint not found."`), preventing object-existence enumeration.
3. **Tier 3 — Comment Visibility Filtering:** When hydrating complaint details (`hydrateComplaintDetail`), `internal_staff` comments are excluded at the SQL level whenever `actor.role === 'student'`.

```mermaid
flowchart TD
  Req(["Authenticated Request to Complaint Route"])
  T1{"Tier 1: Function-Level RBAC<br/>Does caller role hold route permission?<br/>(e.g., requireHod on POST /assign;<br/>rejectAdminRoutine on /api/complaints)"}
  Deny403["403 FORBIDDEN<br/>Audit: UNAUTHORIZED_ACCESS_DENIED"]
  T2{"Tier 2: SQL Object & Department Scoping<br/>(findScopedComplaintRow)"}
  S_SQL["Student Predicate:<br/>WHERE c.id = ? AND c.created_by = actor.id"]
  F_SQL["Faculty Predicate:<br/>WHERE c.id = ? AND c.assigned_to = actor.id<br/>AND c.department_id = actor.departmentId"]
  H_SQL["HOD Predicate:<br/>WHERE c.id = ? AND c.department_id = actor.departmentId"]
  RowFound{"Row returned by scoped SQL?"}
  Deny404["404 NOT_FOUND: 'Complaint not found.'<br/>(Zero metadata leaked; existence hidden)"]
  T3{"Tier 3: Comment Visibility Scope<br/>(hydrateComplaintDetail)<br/>Is actor.role === 'student'?"}
  PublicOnly["SQL Filter: AND cc.visibility = 'student_visible'<br/>(internal_staff notes stripped)"]
  AllNotes["Return both student_visible and internal_staff notes"]
  Out(["Return Scoped ComplaintDetailDto"])

  Req --> T1
  T1 -- No --> Deny403
  T1 -- Yes --> T2
  T2 -- student --> S_SQL --> RowFound
  T2 -- faculty --> F_SQL --> RowFound
  T2 -- hod --> H_SQL --> RowFound
  RowFound -- No --> Deny404
  RowFound -- Yes --> T3
  T3 -- Yes --> PublicOnly --> Out
  T3 -- No --> AllNotes --> Out
```
**Figure 18: Three-tier authorization decision flow: function, object/department, and comment visibility (`apps/api/src/db/complaintRepo.ts`).**

*Listing 4: SQL-level object and department scoping in `findScopedComplaintRow` (`apps/api/src/db/complaintRepo.ts`)*
```typescript
// apps/api/src/db/complaintRepo.ts (abridged)
export function findScopedComplaintRow(
  db: DatabaseHandle,
  complaintId: string,
  actor: { id: string; role: 'student' | 'faculty' | 'hod'; departmentId: string | null },
): ScopedComplaintRow | null {
  if (actor.role === 'student') {
    return (db.prepare(`${BASE_SELECT} WHERE c.id = ? AND c.created_by = ? LIMIT 1`)
      .get(complaintId, actor.id) as ScopedComplaintRow | undefined) ?? null;
  }
  if (actor.role === 'faculty') {
    if (!actor.departmentId) return null;
    return (db.prepare(`${BASE_SELECT} WHERE c.id = ? AND c.assigned_to = ? AND c.department_id = ? LIMIT 1`)
      .get(complaintId, actor.id, actor.departmentId) as ScopedComplaintRow | undefined) ?? null;
  }
  if (!actor.departmentId) return null;
  return (db.prepare(`${BASE_SELECT} WHERE c.id = ? AND c.department_id = ? LIMIT 1`)
    .get(complaintId, actor.departmentId) as ScopedComplaintRow | undefined) ?? null;
}
```

Figures 19, 20, and 21 show the running secure application enforcing these three authorization tiers in the browser.

![Figure 19: Cross-student complaint access denied in Secure Mode](../evidence/screenshots/12-security-bola-cross-student-denied.png)  
**Figure 19: Secure mode BOLA defense (`evidence/screenshots/12-security-bola-cross-student-denied.png`).** When `student2@campus.edu` navigates directly to Student 1's complaint UUID, the server enforces `WHERE c.id = ? AND c.created_by = ?`, returning `404 NOT_FOUND` and disclosing zero grievance fields (`CD-LAB-01` remediation).

![Figure 20: Cross-department access denied in Secure Mode](../evidence/screenshots/13-security-cross-department-denied.png)  
**Figure 20: Secure mode department isolation (`evidence/screenshots/13-security-cross-department-denied.png`).** An HOD or faculty member attempting to access a complaint belonging to another academic department receives `404 NOT_FOUND` (`AUTHZ-05`, `AUTHZ-07`).

![Figure 21: Internal staff note isolation from student view](../evidence/screenshots/17-security-internal-staff-note-isolation.png)  
**Figure 21: Comment visibility isolation (`evidence/screenshots/17-security-internal-staff-note-isolation.png`).** Faculty/HOD `internal_staff` notes are excluded from student API responses and never rendered in the student's complaint detail view (`COMP-03`).

---

### 5.4 Strict Zod `4.6.7` Validation and Parameterized SQL Defense
Every mutation schema in `@campusdesk/shared` is declared with `z.strictObject(...)` / `.strict()`, rejecting unknown properties (mass-assignment attempts such as injecting `"role": "admin"` or `"status": "closed"`) with `400 VALIDATION_ERROR`. In database repositories (`apps/api/src/db/`), 100% of values are passed as bound `?` parameters to `better-sqlite3`, `LIKE` search terms are sanitized with `escapeLikePattern` (`ESCAPE '\\'`), and `ORDER BY` sort columns are selected via static `CASE WHEN ? = ...` SQL expressions, as shown in Listing 5.

*Listing 5: Wildcard-escaped parameterized search and allow-listed `CASE` sorting (`apps/api/src/utils/sql.ts` & `apps/api/src/db/complaintRepo.ts`)*
```typescript
// apps/api/src/utils/sql.ts
export function escapeLikePattern(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
  return `%${escaped}%`;
}

// apps/api/src/db/complaintRepo.ts (inside listScopedComplaints)
WHERE c.created_by = ?
  AND (? IS NULL OR c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\')
  AND (? IS NULL OR c.status = ?)
ORDER BY
  CASE WHEN ? = 'createdAt' AND ? = 'asc'  THEN c.created_at END ASC,
  CASE WHEN ? = 'createdAt' AND ? = 'desc' THEN c.created_at END DESC,
  CASE WHEN ? = 'priority'  AND ? = 'desc' THEN (CASE c.priority WHEN 'low' THEN 1 WHEN 'standard' THEN 2 WHEN 'high' THEN 3 WHEN 'urgent' THEN 4 END) END DESC,
  c.created_at DESC
LIMIT ? OFFSET ?
```

---

### 5.5 Contextual React Output Encoding, Security Headers and CSP
In `apps/web/src/`, all user-supplied fields (`subject`, `description`, `comment.body`, `displayName`) are rendered exclusively via React 19 JSX text node interpolation (`{complaint.description}`). A full repository scan confirmed **zero occurrences** of `dangerouslySetInnerHTML` or `.innerHTML`. As defense-in-depth, `createSecurityHeadersMiddleware` in `apps/api/src/middleware/securityHeaders.ts` sets the HTTP response headers listed in Listing 6 and Table 11. Figure 22 shows a stored `<script>` payload rendered harmlessly as plain text in the secure UI.

*Listing 6: Helmet Content Security Policy and browser hardening headers (`apps/api/src/middleware/securityHeaders.ts`)*
```typescript
export function createSecurityHeadersMiddleware(isTls: boolean): RequestHandler {
  return helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
      },
    },
    xContentTypeOptions: true,
    frameguard: { action: 'deny' },
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
    crossOriginOpenerPolicy: { policy: 'same-origin' },
    crossOriginResourcePolicy: { policy: 'same-origin' },
    hsts: isTls ? { maxAge: 31536000, includeSubDomains: true, preload: false } : false,
  });
}
```

**Table 11: HTTP security response headers enforced by Helmet on the secure build**

| HTTP Response Header | Value on Secure Build (`:4000`) | Security Purpose | Verification Test |
| :--- | :--- | :--- | :---: |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` | Blocks inline XSS scripts, untrusted script origins, plugin objects, and framing | `HEAD-01`, `REM-03`, `P6-CTRL-BROWSER` |
| `X-Content-Type-Options` | `nosniff` | Prevents browser MIME-sniffing of `application/json` responses into executable HTML | `HEAD-01`, `P6-CTRL-BROWSER` |
| `X-Frame-Options` | `DENY` | Prevents clickjacking via `<iframe>` or `<frame>` embedding | `HEAD-01`, `P6-CTRL-BROWSER` |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Prevents full URL path leakage in cross-origin `Referer` headers | `HEAD-01`, `P6-CTRL-BROWSER` |
| `Cross-Origin-Opener-Policy` | `same-origin` | Isolates the browsing context group from cross-origin popups | `HEAD-01` |
| `Cross-Origin-Resource-Policy` | `same-origin` | Prevents cross-origin embedding of API resources | `HEAD-01` |
| `X-Powered-By` | *(Removed)* | Suppresses Express framework fingerprinting banner | `HEAD-01` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` *(when `isTls=true`)* | Enforces HTTPS transport once TLS mode (`npm run start:https`) is active | `HEAD-01` |

![Figure 22: Stored XSS payload rendered safely as literal text in Secure Mode](../evidence/screenshots/16-security-xss-safe-rendering.png)  
**Figure 22: Secure mode XSS defense (`evidence/screenshots/16-security-xss-safe-rendering.png`).** A complaint containing `<script>` and HTML markup is stored as plain data and rendered verbatim as inert text by React 19 JSX escaping under a strict `script-src 'self'` CSP (`CD-LAB-03` defense).

---

### 5.6 Append-Only Audit Trail and Fail-Secure Error Handling
Every security event is written to `audit_events` with the request's `X-Request-Id` (`req.requestId`) and minimized JSON metadata (`metadata_minimized`, storing 12-character SHA-256 email prefixes rather than raw passwords or tokens). For routine operational events, `recordBestEffortAudit` logs any unexpected audit failure without crashing the response, whereas for **Administrator Support Access** (`/api/admin/support/complaints/:id`), audit logging is **fail-closed** inside the transaction: if the `ADMIN_SUPPORT_COMPLAINT_VIEWED` audit insert fails, the read itself is aborted. Finally, `errorHandlerMiddleware` (`apps/api/src/middleware/errorHandler.ts`) catches all unhandled exceptions and returns a generic `500 INTERNAL_ERROR` envelope without leaking SQL text, file paths, or stack traces (`ERR-01`).

---

### 5.7 Mapping to OWASP Top 10:2021 and OWASP API Security Top 10:2023
Table 12 maps the controls implemented in CampusDesk's secure build to the OWASP Top 10:2021 and OWASP API Security Top 10:2023 categories, along with the corresponding intentional lab demonstration (`CD-LAB-01..05`).

**Table 12: Mapping of CampusDesk controls to OWASP Top 10:2021 & OWASP API Top 10:2023**

| OWASP Category | Control Implemented in Secure CampusDesk Build | Lab Counterpart & Verification Test |
| :--- | :--- | :--- |
| **A01:2021 / API1:2023 Broken Object Level Authorization (BOLA)** | SQL-embedded ownership (`WHERE c.created_by = ?`) and department/assignment scoping (`findScopedComplaintRow`) returning `404 NOT_FOUND`; `internal_staff` comment filtering | `CD-LAB-01` (Lab) vs. `AUTHZ-01..07`, `REM-01`, `P6-CD-LAB-01` (Secure) |
| **A01:2021 / API5:2023 Broken Function Level Authorization (BFLA)** | Server-authoritative `requireHod`, `requireAdmin`, `requireStudent`, and `rejectAdminRoutine` middleware; atomic department check on faculty assignment | `CD-LAB-02` (Lab) vs. `AUTHZ-08..09`, `REM-02`, `P6-CD-LAB-02` (Secure) |
| **A02:2021 Cryptographic Failures** | Salted async `scrypt` (`N=16384, r=8, p=1, keylen=64`), `timingSafeEqual`, 256-bit opaque session tokens stored as SHA-256 digests, zero secrets in API responses or logs | `AUTH-03 / AUTH-04` unit suite |
| **A03:2021 Injection (SQLi & Stored XSS)** | 100% parameterized `better-sqlite3` queries, `escapeLikePattern` (`ESCAPE '\\'`), static `CASE` sorting, React 19 JSX text encoding (`0` `dangerouslySetInnerHTML`), Helmet CSP | `CD-LAB-03` & `CD-LAB-04` (Lab) vs. `INJ-01`, `REM-03..04`, `P6-CD-LAB-03..04` (Secure) |
| **A04:2021 / API3:2023 Insecure Design & Mass Assignment** | `.strict()` Zod `4.6.7` schemas rejecting unknown properties (`400`), 7-state transition matrix, mandatory audited justification for admin support reads, physical lab isolation | `INPUT-01..02`, `COMP-04..05`, `P6-ISOLATION` |
| **A05:2021 Security Misconfiguration** | Helmet security headers (`CSP`, `nosniff`, `DENY`, `Referrer-Policy`), strict `Origin` allowlist, `100kb` body cap (`413`), fail-secure generic `500` handler, loopback bind check | `HEAD-01`, `CSRF-02`, `ERR-01`, `P6-CTRL-CSRF-VAL` |
| **A06:2021 Vulnerable and Outdated Components** | Migrated `zod@3.24.2 -> 4.6.7` in Phase 2.6; `npm audit --omit=dev` verified `0` production vulnerabilities | `ZOD4-MIG-01..07`, Phase 2.6 / 5 / 6 `npm audit` |
| **A07:2021 Identification and Authentication Failures** | Uniform `401` login error + `verifyDummyPassword` (`scrypt`), `LoginRateLimiter` (`5` email+IP / `20` IP per `60s` -> `429`), session rotation on login, 30m idle & 8h absolute expiry | `CD-LAB-05` (Lab) vs. `AUTH-01..09`, `REM-05`, `P6-CD-LAB-05` (Secure) |
| **A08:2021 Software and Data Integrity Failures** | Per-session HMAC-SHA256 `X-CSRF-Token` on all mutations, SQLite `CHECK` & `ON DELETE RESTRICT` constraints, `BEGIN IMMEDIATE` transactions | `CSRF-01`, `DB-01..02` |
| **A09:2021 Security Logging and Monitoring Failures** | Append-only `audit_events` & `complaint_status_history` with SQLite `BEFORE UPDATE/DELETE` `ABORT` triggers and `X-Request-Id` correlation | `AUD-04`, `UI-01b` |
| **A10:2021 Server-Side Request Forgery (SSRF)** | Zero outbound HTTP/URL-fetching endpoints exist in the application architecture | Architectural review |


<div style="page-break-after: always;"></div>

---

## 6. VULNERABILITY LAB IMPLEMENTATION (`CD-LAB-01` TO `CD-LAB-05`)

### 6.1 Academic Purpose and Fail-Closed Containment Gates
To demonstrate how real-world vulnerabilities arise from missing security controls—and to provide a live target against which VAPT probes can be validated—CampusDesk includes an isolated vulnerability laboratory under `lab/vulnerable/`. Listing 7 shows the fail-closed startup gate (`loadLabConfig` in `lab/vulnerable/config/env.ts`), which refuses to boot if `HOST !== '127.0.0.1'`, if `CAMPUSDESK_LAB_MODE !== 'true'`, or if `NODE_ENV` is `'production'`. Figure 23 shows the isolated lab dashboard running on `http://127.0.0.1:4001/lab`.

*Listing 7: Fail-closed startup gate enforcing loopback binding and development/test allowlist (`lab/vulnerable/config/env.ts`)*
```typescript
export function loadLabConfig(sourceEnv: NodeJS.ProcessEnv = process.env): LabRuntimeConfig {
  const host = sourceEnv.HOST || '127.0.0.1';
  if (host !== '127.0.0.1') {
    throw new Error(`[LAB FATAL] Refusing startup: HOST must be exactly "127.0.0.1" (received "${host}").`);
  }
  if (sourceEnv.CAMPUSDESK_LAB_MODE !== 'true') {
    throw new Error('[LAB FATAL] Refusing startup: CAMPUSDESK_LAB_MODE must be explicitly set to "true".');
  }
  const nodeEnv = sourceEnv.NODE_ENV || 'development';
  if (!['development', 'test'].includes(nodeEnv)) {
    throw new Error(`[LAB FATAL] Refusing startup: NODE_ENV must be "development" or "test" (received "${nodeEnv}").`);
  }
  return {
    host: '127.0.0.1',
    port: Number(sourceEnv.LAB_PORT || 4001),
    nodeEnv: nodeEnv as 'development' | 'test',
    dbPath: path.resolve(sourceEnv.CAMPUSDESK_LAB_DB_PATH || 'data/campusdesk-lab.db'),
    labSecret: sourceEnv.CAMPUSDESK_LAB_SECRET || 'lab-secret-key-minimum-32-chars-long-for-campusdesk-lab',
    sessionCookieName: 'campusdesk_lab_session',
  };
}
```

![Figure 23: Isolated Vulnerability Lab dashboard and safety warning banner](../lab/evidence/screenshots/lab-01-dashboard.png)  
**Figure 23: Isolated Vulnerability Lab dashboard (`lab/evidence/screenshots/lab-01-dashboard.png`).** Bound strictly to `http://127.0.0.1:4001/lab` with `data/campusdesk-lab.db` and `campusdesk_lab_session`. Displays the prominent educational warning banner and interactive harnesses for `CD-LAB-01` through `CD-LAB-05`.

---

### 6.2 Overview of the Five Intentional Weaknesses
Table 13 summarises the five intentional weaknesses implemented in `lab/vulnerable/`.

**Table 13: Summary of the five intentional weaknesses in `lab/vulnerable/` (`CD-LAB-01..05`)**

| Lab ID | Vulnerability Name | OWASP / CWE Classification | Vulnerable Lab Route (`:4001`) | Root Cause in `lab/vulnerable/` | Verified CVSS v3.1 |
| :---: | :--- | :--- | :--- | :--- | :---: |
| **CD-LAB-01** | Broken Object-Level Authorization (BOLA / IDOR) | OWASP API1:2023<br>CWE-639 | `GET /lab/api/complaints/:id` | Queries `WHERE c.id = ?` without checking `c.created_by = req.labUser.id` or department scope | **6.5 Medium** |
| **CD-LAB-02** | Broken Function-Level Authorization (BFLA) | OWASP API5:2023<br>CWE-285 | `POST /lab/api/complaints/:id/assign` | Uses `requireLabAuth` only; omits server-side `role === 'hod'` verification | **5.4 Medium** |
| **CD-LAB-03** | Stored Cross-Site Scripting (Stored XSS) | OWASP A03:2021<br>CWE-79 | `POST /lab/api/complaints` &<br>`GET /lab/complaints/:id/view` | Interpolates `${complaint.description}` directly into raw `text/html` without encoding or CSP | **5.4 Medium** |
| **CD-LAB-04** | SQL Injection (Read-Only Bounded Search) | OWASP A03:2021<br>CWE-89 | `GET /lab/api/complaints/search?q=` | Concatenates `${q}` directly into SQL `WHERE` clause (`LIMIT 5`, single-statement `db.prepare()`) | **5.3 Medium** |
| **CD-LAB-05** | User Enumeration & Unthrottled Authentication | OWASP A07:2021<br>CWE-204 & CWE-307 | `POST /lab/api/auth/login` | Returns `"User not found"` vs. `"Wrong password"` and omits rate-limiting middleware | **5.3 Medium** |

---

### 6.3 `CD-LAB-01`: Broken Object-Level Authorization (BOLA / IDOR)
- **Classification:** OWASP API1:2023 (Broken Object Level Authorization) / CWE-639.
- **Root Cause:** As shown in Listing 8, `GET /lab/api/complaints/:id` verifies that the user is signed in (`requireLabAuth`) but queries `WHERE c.id = ?` without filtering on `c.created_by` or `c.department_id`.
- **Controlled PoC & Observed Lab Behavior:** Signed in as `student2@campus.edu`, requesting Student 1's complaint (`11111111-1111-4111-8111-000000000001`) returns `HTTP 200 OK` containing Student 1's full grievance narrative, ticket reference (`CD-2026-0001`), and creator email (`student1@campus.edu`), as shown in Figure 24.

*Listing 8: Missing ownership predicate in `CD-LAB-01` (`lab/vulnerable/routes/complaints.ts`)*
```typescript
router.get('/:id', requireLabAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  // VULNERABILITY (CD-LAB-01): Missing ownership check (WHERE c.id = ? AND c.created_by = ?)
  const complaint = db.prepare(`
    SELECT c.*, d.name AS department_name, cat.name AS category_name,
           u.display_name AS creator_name, u.email AS creator_email
    FROM complaints c
    JOIN departments d ON c.department_id = d.id
    JOIN complaint_categories cat ON c.category_id = cat.id
    JOIN users u ON c.created_by = u.id
    WHERE c.id = ?
  `).get(id);
  res.json({ success: true, authenticatedUser: req.labUser, complaint });
});
```

![Figure 24: Lab CD-LAB-01 BOLA demonstration](../lab/evidence/screenshots/lab-02-bola-idor.png)  
**Figure 24: Lab `CD-LAB-01` BOLA demonstration (`lab/evidence/screenshots/lab-02-bola-idor.png`).** Authenticated as `student2@campus.edu`, fetching Student 1's complaint UUID returns `200 OK` with Student 1's confidential grievance details.

---

### 6.4 `CD-LAB-02`: Broken Function-Level Authorization (BFLA)
- **Classification:** OWASP API5:2023 (Broken Function Level Authorization) / CWE-285.
- **Root Cause:** Listing 9 shows that `POST /lab/api/complaints/:id/assign` checks `requireLabAuth` but performs zero check on `req.labUser.role`.
- **Controlled PoC & Observed Lab Behavior:** Signed in as `student1@campus.edu` (`role: 'student'`), sending `{ "facultyId": "d1d2d3d4-3333-4333-8333-000000000001" }` against unassigned ticket `11111111-1111-4111-8111-000000000003` returns `HTTP 200 OK` and mutates `status` to `'assigned'` in `data/campusdesk-lab.db` (Figure 25).

*Listing 9: Missing role check on privileged assignment route in `CD-LAB-02` (`lab/vulnerable/routes/complaints.ts`)*
```typescript
router.post('/:id/assign', requireLabAuth, (req: Request, res: Response) => {
  const { id } = req.params;
  const { facultyId } = req.body || {};
  // VULNERABILITY (CD-LAB-02): No check that req.labUser.role === 'hod'
  db.prepare(`UPDATE complaints SET assigned_to = ?, status = 'assigned', updated_at = ? WHERE id = ?`)
    .run(faculty.id, nowIso, id);
  res.json({ success: true, assignedBy: req.labUser, assignedTo: faculty, newStatus: 'assigned' });
});
```

![Figure 25: Lab CD-LAB-02 BFLA demonstration](../lab/evidence/screenshots/lab-03-bfla.png)  
**Figure 25: Lab `CD-LAB-02` BFLA demonstration (`lab/evidence/screenshots/lab-03-bfla.png`).** A student account (`student1@campus.edu`) invokes the administrative faculty-assignment endpoint and mutates the ticket to `assigned`.

---

### 6.5 `CD-LAB-03`: Stored Cross-Site Scripting (Stored XSS)
- **Classification:** OWASP Top 10 A03:2021 (Injection) / CWE-79.
- **Root Cause:** `POST /lab/api/complaints` stores raw HTML/JavaScript into `complaints.description`, and `GET /lab/complaints/:id/view` (`lab/vulnerable/ui/view.ts`, Listing 10) interpolates `${complaint.description}` directly into a server-rendered `text/html` document with no HTML entity escaping and no `Content-Security-Policy` header.
- **Controlled PoC & Observed Lab Behavior:** Submitting harmless marker `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>` and opening `/lab/complaints/:id/view` renders a live `<b id="xss-marker">` DOM element and executes `console.log("XSS Executed")` in the browser (Figure 26).

*Listing 10: Unescaped template interpolation in `CD-LAB-03` (`lab/vulnerable/ui/view.ts`)*
```typescript
// VULNERABILITY (CD-LAB-03): Raw unescaped string interpolation without CSP
router.get('/complaints/:id/view', (req: Request, res: Response) => {
  const complaint = db.prepare('SELECT * FROM complaints WHERE id = ?').get(req.params.id) as any;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!DOCTYPE html><html><body>
    <div class="desc-box">${complaint.description}</div>
  </body></html>`);
});
```

![Figure 26: Lab CD-LAB-03 Stored XSS demonstration](../lab/evidence/screenshots/lab-04-stored-xss.png)  
**Figure 26: Lab `CD-LAB-03` Stored XSS demonstration (`lab/evidence/screenshots/lab-04-stored-xss.png`).** The dedicated lab HTML view interpolates `complaint.description` without escaping, rendering the red `#xss-marker` DOM node and executing the inline `<script>`.

---

### 6.6 `CD-LAB-04`: SQL Injection (Read-Only Bounded Search)
- **Classification:** OWASP Top 10 A03:2021 (Injection) / CWE-89.
- **Root Cause:** As shown in Listing 11, `GET /lab/api/complaints/search?q=...` concatenates the query string `${q}` directly into a SQL statement using template literals. To keep the academic demonstration 100% non-destructive, execution uses `better-sqlite3` single-statement `db.prepare(sql).all()` (`db.exec()` is forbidden, preventing stacked `DROP` or `UPDATE` statements), projects only 4 non-sensitive summary columns (`id, ticket_ref, subject, status`), and enforces a hard `LIMIT 5`.
- **Controlled PoC & Observed Lab Behavior:** Sending `q=NoSuchKeyword12345' OR '1'='1` injects an always-true predicate (`'1'='1'`), returning `HTTP 200 OK` with 4 cross-department complaint summaries (Figure 27).

*Listing 11: Unparameterized SQL string concatenation in `CD-LAB-04` (`lab/vulnerable/routes/complaints.ts`)*
```typescript
router.get('/search', (req: Request, res: Response) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  // VULNERABILITY (CD-LAB-04): Raw string interpolation into SQL WHERE clause
  const sql = `SELECT id, ticket_ref, subject, status FROM complaints WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`;
  const rows = db.prepare(sql).all();
  res.json({ success: true, query: q, count: rows.length, complaints: rows });
});
```

![Figure 27: Lab CD-LAB-04 SQL Injection demonstration](../lab/evidence/screenshots/lab-05-sqli.png)  
**Figure 27: Lab `CD-LAB-04` SQL Injection demonstration (`lab/evidence/screenshots/lab-05-sqli.png`).** The boolean tautology payload alters the SQL `WHERE` logic and extracts 4 complaint summaries across departments.

---

### 6.7 `CD-LAB-05`: User Enumeration and Unthrottled Authentication
- **Classification:** OWASP Top 10 A07:2021 (Identification and Authentication Failures) / CWE-204 & CWE-307.
- **Root Cause:** Listing 12 shows that `POST /lab/api/auth/login` returns `"User not found"` when the email lookup misses versus `"Wrong password"` when password verification fails, and applies zero rate-limiting middleware.
- **Controlled PoC & Observed Lab Behavior:** Probing an unknown email vs. `student1@campus.edu` yields distinct `401` messages confirming account existence, and 6 rapid consecutive login attempts all return `401` with zero `429` throttling (Figure 28).

*Listing 12: Discrepant login error messages and missing rate limiter in `CD-LAB-05` (`lab/vulnerable/routes/auth.ts`)*
```typescript
router.post('/login', async (req: Request, res: Response) => {
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email.trim().toLowerCase()) as any;
  if (!user) {
    // VULNERABILITY (CD-LAB-05a): Discloses that the email is not registered
    res.status(401).json({ success: false, error: 'User not found' });
    return;
  }
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    // VULNERABILITY (CD-LAB-05b): Confirms email exists; no rate limiter attached
    res.status(401).json({ success: false, error: 'Wrong password' });
    return;
  }
  // ...
});
```

![Figure 28: Lab CD-LAB-05 User Enumeration and unthrottled login burst](../lab/evidence/screenshots/lab-06-auth-enum.png)  
**Figure 28: Lab `CD-LAB-05` User Enumeration and unthrottled login burst (`lab/evidence/screenshots/lab-06-auth-enum.png`).** Shows the distinct `"User not found"` vs. `"Wrong password"` responses and 6 rapid failed attempts completing with `0` HTTP `429` responses.

<div style="page-break-after: always;"></div>

---

## 7. VULNERABILITY ASSESSMENT AND PENETRATION TESTING (VAPT)

### 7.1 Assessment Scope, Target Environments and Rules of Engagement
In Phase 4, an authorized comparative VAPT assessment was executed against:
- **Vulnerable Lab Target:** `http://127.0.0.1:4001` (`data/campusdesk-lab.db`, cookie `campusdesk_lab_session`)
- **Hardened Secure Target:** `http://127.0.0.1:4000` & `http://127.0.0.1:5173` (`data/campusdesk-secure.db`, cookie `campusdesk_session`)

All tests complied strictly with `docs/LAB_SAFETY.md`: loopback-only traffic, synthetic `@campus.edu` identities, bounded read-only SQL tautology probes (`LIMIT 5`), harmless `#xss-marker` DOM payloads, max 6-request login bursts, automatic database rollback after BFLA tests, and full redaction of credentials and session cookies in `lab/evidence/vapt/`.

### 7.2 VAPT Methodology and Security Lifecycle
Figure 29 depicts the four-stage security verification lifecycle executed across Phases 3 through 6.

```mermaid
flowchart LR
  subgraph Stage1["1. IDENTIFICATION & LAB MODELING (Phase 3)"]
    S1A["Inspect OWASP Top 10 & API Top 10"]
    S1B["Model CD-LAB-01..05 in isolated lab/vulnerable/ (:4001)"]
    S1A --> S1B
  end

  subgraph Stage2["2. CONTROLLED EXPLOITATION & VAPT (Phase 4)"]
    S2A["Run vapt-execution.ts & Playwright PoC probes"]
    S2B["Capture raw HTTP dossiers, DOM/console & DB state"]
    S2C["Calculate verified FIRST.org CVSS v3.1 vectors"]
    S2A --> S2B --> S2C
  end

  subgraph Stage3["3. REMEDIATION & HARDENING (Phase 5)"]
    S3A["Enforce SQL Ownership/Dept Scope, requireHod, JSX Encoding, CSP, Bound SQL, Dummy scrypt & Rate Limit on :4000/:5173"]
    S3B["Preserve lab/vulnerable/ untouched on :4001"]
    S3A --> S3B
  end

  subgraph Stage4["4. INDEPENDENT VERIFICATION (Phase 6)"]
    S4A["Replay all 5 attacks on Secure vs Lab (REM-01..05, P6-*)"]
    S4B["Verify 95 Node tests + 6 Playwright suites + 0 npm audit vulns"]
    S4A --> S4B
  end

  Stage1 --> Stage2 --> Stage3 --> Stage4
```
**Figure 29: End-to-end VAPT lifecycle: identification, exploitation, remediation, and independent verification.**

---

### 7.3 Confirmed Findings and Verified CVSS v3.1 Scoring Justifications
Every CVSS v3.1 base score was mathematically verified from its vector string using the FIRST.org CVSS v3.1 specification equations (Table 14). Scores reflect actual demonstrated impact and privilege requirements rather than inflated worst-case assumptions.

**Table 14: Verified CVSS v3.1 base scores, vector strings, and metric justifications**

| Vuln ID | Vulnerability | CVSS v3.1 Vector String | ISS / Impact / Exploitability | Verified Base Score | Metric Rationale (Demonstrated Reality) |
| :---: | :--- | :--- | :---: | :---: | :--- |
| **CD-LAB-01** | BOLA / IDOR | `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N` | `ISS = 0.5600`<br>`Imp = 3.5952`<br>`Exp = 2.8353` | **6.5 Medium** | Network vector (`AV:N`), low complexity (`AC:L`), requires low-privilege student session (`PR:L`), no user interaction (`UI:N`), unchanged scope (`S:U`), high confidentiality loss of private peer grievances (`C:H`), read-only (`I:N/A:N`). |
| **CD-LAB-02** | BFLA | `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:L` | `ISS = 0.3916`<br>`Imp = 2.5141`<br>`Exp = 2.8353` | **5.4 Medium** | Authenticated student (`PR:L`) invokes HOD assignment over HTTP (`AV:N/AC:L/UI:N/S:U`); mutates ticket workflow ownership (`I:L`) and disrupts departmental triage queue (`A:L`) without dumping confidential tables (`C:N`). |
| **CD-LAB-03** | Stored XSS | `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N` | `ISS = 0.3916`<br>`Imp = 2.7268`<br>`Exp = 2.2682` | **5.4 Medium** | Student (`PR:L`, weight `0.68` under `S:C`) submits stored payload (`AV:N/AC:L`); requires victim to open `/view` (`UI:R`); scope changes to victim browser DOM (`S:C`) permitting DOM read/modification (`C:L/I:L/A:N`). |
| **CD-LAB-04** | SQL Injection | `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` | `ISS = 0.2200`<br>`Imp = 1.4124`<br>`Exp = 3.8870` | **5.3 Medium** | Unauthenticated (`PR:N`) network search (`AV:N/AC:L/UI:N/S:U`); boolean tautology leaks cross-department complaint subjects/statuses bounded to 4 summary columns and `LIMIT 5` (`C:L`), single-statement read-only (`I:N/A:N`). |
| **CD-LAB-05** | User Enum & Auth Abuse | `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N` | `ISS = 0.2200`<br>`Imp = 1.4124`<br>`Exp = 3.8870` | **5.3 Medium** | Unauthenticated (`PR:N`) login probing (`AV:N/AC:L/UI:N/S:U`); distinct error strings confirm valid institutional accounts (`C:L`) with zero rate limiting (`I:N/A:N`). |

---

### 7.4 VAPT Proof-of-Concept Visual Evidence and Secure Counterpart Comparison
Table 15 compares the exact HTTP probes executed in `lab/tests/vapt-execution.ts` (`VAPT-01` through `VAPT-05`) across both servers, and Figures 30 through 34 display the Phase 4 VAPT screenshots captured in `lab/evidence/vapt/screenshots/`.

**Table 15: Side-by-side VAPT probe results: Vulnerable Lab (`:4001`) vs. Secure API (`:4000`)**

| Register ID | Probe Description & Synthetic Actor | Vulnerable Lab Response (`:4001`) | Secure Application Response (`:4000` / `:5173`) |
| :---: | :--- | :--- | :--- |
| `VAPT-01-LAB`<br>`VAPT-01-SEC` | `student2@campus.edu` requests Student 1's complaint `11111111-1111-4111-8111-000000000001` | `200 OK` — Full grievance subject, description, and `student1@campus.edu` disclosed | `404 NOT_FOUND` — `{"error":{"code":"NOT_FOUND","message":"Complaint not found."}}` |
| `VAPT-02-LAB`<br>`VAPT-02-SEC` | `student1@campus.edu` sends `POST /complaints/...0003/assign` (`facultyId = faculty1`) | `200 OK` — DB row mutated from `submitted` (`NULL`) to `assigned` (`faculty1`) | `403 FORBIDDEN` — Blocked by `requireHod`; DB row remains `submitted` (`NULL`) |
| `VAPT-03-LAB`<br>`VAPT-03-SEC` | Submit `<b id="xss-marker">...</b><script>console.log("XSS Executed");</script>` and open view | `200 OK text/html` — `#xss-marker` node created in DOM; console logs `"XSS Executed"`; no CSP | `201/200 application/json` + Helmet CSP (`script-src 'self'`); React renders literal text (`#xss-marker` count = `0`) |
| `VAPT-04-LAB`<br>`VAPT-04-SEC` | Search query `q=NoSuchKeyword12345' OR '1'='1` | `200 OK` — Boolean tautology returns `4` complaint summaries across CSE/ECE/FAC | `200 OK` — Parameterized `LIKE ? ESCAPE '\\'` returns `0` items (`total: 0`) |
| `VAPT-05-LAB`<br>`VAPT-05-SEC` | Probe unknown vs. known email + 6 rapid failed login attempts | `401` `"User not found"` vs. `"Wrong password"`; statuses `[401,401,401,401,401,401]` | Uniform `401` `"Invalid email or password."`; burst statuses `[401,401,401,401,401,429]` |

![Figure 30: Phase 4 VAPT BOLA unauthorized access proof](../lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png)  
**Figure 30: Phase 4 VAPT PoC evidence for `CD-LAB-01` (`lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png`).** Confirms unauthorized cross-student disclosure of Student 1's grievance to Student 2 on `:4001`.

![Figure 31: Phase 4 VAPT BFLA student assignment proof](../lab/evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png)  
**Figure 31: Phase 4 VAPT PoC evidence for `CD-LAB-02` (`lab/evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png`).** Confirms unauthorized student execution of faculty assignment on `:4001`.

![Figure 32: Phase 4 VAPT Stored XSS DOM and console execution proof](../lab/evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png)  
**Figure 32: Phase 4 VAPT PoC evidence for `CD-LAB-03` (`lab/evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png`).** Confirms live DOM injection of `#xss-marker` in the unencoded lab HTML view.

![Figure 33: Phase 4 VAPT SQL injection tautology results](../lab/evidence/vapt/screenshots/vapt-04-sqli-tautology-results.png)  
**Figure 33: Phase 4 VAPT PoC evidence for `CD-LAB-04` (`lab/evidence/vapt/screenshots/vapt-04-sqli-tautology-results.png`).** Confirms boolean tautology extraction of 4 complaint summaries on `:4001`.

![Figure 34: Phase 4 VAPT user enumeration and rate-limit bypass proof](../lab/evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png)  
**Figure 34: Phase 4 VAPT PoC evidence for `CD-LAB-05` (`lab/evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png`).** Confirms discrepant login error messages and absence of `429` throttling on `:4001`.

<div style="page-break-after: always;"></div>

---

## 8. SECURITY REMEDIATION

### 8.1 Remediation Strategy and Lab Preservation
In Phase 5, all five VAPT findings were verified as remediated in the secure CampusDesk application (`apps/api`, `apps/web`, `packages/shared`) while preserving `lab/vulnerable/` unmodified on port `4001` for academic grading.

### 8.2 Code-Level Remediations for `CD-LAB-01` through `CD-LAB-05`
Table 16 summarises the vulnerable lab code pattern, the remediated implementation in the secure build, and the automated regression tests verifying each fix.

**Table 16: Remediation summary: vulnerable code pattern, secure fix, and verification test**

| Vuln ID | Vulnerable Lab Code (`lab/vulnerable/`) | Secure Application Implementation (`apps/api/` & `apps/web/`) | Automated Regression Tests |
| :---: | :--- | :--- | :--- |
| **CD-LAB-01** | `WHERE c.id = ?` (no ownership or department predicate) | `findScopedComplaintRow` (`apps/api/src/db/complaintRepo.ts`): enforces `WHERE c.id = ? AND c.created_by = ?` (student), `assigned_to = ? AND department_id = ?` (faculty), `department_id = ?` (HOD); returns `404 NOT_FOUND`; `rejectAdminRoutine` blocks admin routine reads (`403`) | `REM-01`, `AUTHZ-01..07`, `P6-CD-LAB-01` |
| **CD-LAB-02** | `router.post('/:id/assign', requireLabAuth, ...)` (no role check) | `router.post('/complaints/:id/assign', authenticate, csrf, requireHod, validateUuidParam('id'), validateBody(assignComplaintSchema), ...)` + `assignComplaintService` inside `runInImmediateTransaction` verifying same-department active faculty | `REM-02`, `AUTHZ-08`, `P6-CD-LAB-02` |
| **CD-LAB-03** | Raw HTML template `${complaint.description}` with no escaping and no CSP | JSON-only API (`nosniff`) + React 19 JSX contextual text encoding (`{complaint.description}`, `0` `dangerouslySetInnerHTML`) + Helmet CSP (`default-src 'self'; script-src 'self'; object-src 'none'; frame-ancestors 'none'`) | `REM-03`, `HEAD-01`, `P6-CD-LAB-03`, `security-remediation.spec.ts` |
| **CD-LAB-04** | Template literal SQL `WHERE subject = '${q}' OR subject LIKE '%${q}%'` | Parameterized `better-sqlite3` query `c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\'` with `escapeLikePattern(query.q)`, `complaintListQuerySchema.strict()`, and static `CASE` sorting | `REM-04`, `INJ-01`, `P6-CD-LAB-04` |
| **CD-LAB-05** | `"User not found"` vs. `"Wrong password"` + no rate limiter | Uniform `401` `"Invalid email or password."` + `verifyDummyPassword(password)` (`scrypt`) on unknown/inactive users + `LoginRateLimiter` (`5` email+IP / `20` IP per `60s` -> `429` + `Retry-After`) + session rotation on login | `REM-05`, `AUTH-01..09`, `P6-CD-LAB-05` |

---

### 8.3 Before-and-After Remediation Comparison and Browser Evidence
Figures 35 through 43 present the nine Playwright Chromium remediation verification screenshots (`evidence/remediation/screenshots/rem-01..09-*.png`) captured by `tests/e2e/security-remediation.spec.ts` against the running secure application.

![Figure 35: Student 1 permitted access to own complaint](../evidence/remediation/screenshots/rem-01-student-permitted-access.png)  
**Figure 35: Phase 5 Remediation (`evidence/remediation/screenshots/rem-01-student-permitted-access.png`).** `student1@campus.edu` is permitted to view their own submitted complaint (`200 OK`), confirming legitimate student workflows remain intact after `CD-LAB-01` remediation.

![Figure 36: Student 2 denied access to Student 1's complaint](../evidence/remediation/screenshots/rem-02-cross-student-access-denied.png)  
**Figure 36: Phase 5 Remediation (`evidence/remediation/screenshots/rem-02-cross-student-access-denied.png`).** When `student2@campus.edu` requests Student 1's complaint UUID, the secure API returns `404 NOT_FOUND` and the UI displays the not-found state without leaking any grievance content (`CD-LAB-01` fixed).

![Figure 37: Student unauthorized faculty assignment denied](../evidence/remediation/screenshots/rem-03-unauthorized-assignment-denied.png)  
**Figure 37: Phase 5 Remediation (`evidence/remediation/screenshots/rem-03-unauthorized-assignment-denied.png`).** In a student session, no faculty-assignment controls are rendered and a direct `POST /api/complaints/:id/assign` probe with a valid CSRF token is rejected with `403 FORBIDDEN`, leaving SQLite unchanged (`CD-LAB-02` fixed).

![Figure 38: Authorized CSE HOD faculty assignment succeeding](../evidence/remediation/screenshots/rem-04-authorized-hod-assignment.png)  
**Figure 38: Phase 5 Remediation (`evidence/remediation/screenshots/rem-04-authorized-hod-assignment.png`).** Logged in as `hod.cse@campus.edu`, assigning a CSE complaint to active CSE faculty member Dr. Priya Nair succeeds (`200 OK`), transitioning the ticket to `Assigned` (`CD-LAB-02` verified).

![Figure 39: Stored XSS payload rendered safely as literal text](../evidence/remediation/screenshots/rem-05-stored-xss-safe-rendering.png)  
**Figure 39: Phase 5 Remediation (`evidence/remediation/screenshots/rem-05-stored-xss-safe-rendering.png`).** The Phase 4 payload `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>` is rendered verbatim as plain text; Playwright verified `locator('#xss-marker').count() === 0` and zero console executions (`CD-LAB-03` fixed).

![Figure 40: SQL injection boolean payload treated as literal search input](../evidence/remediation/screenshots/rem-06-sqli-literal-search.png)  
**Figure 40: Phase 5 Remediation (`evidence/remediation/screenshots/rem-06-sqli-literal-search.png`).** Searching for `NoSuchKeyword12345' OR '1'='1` binds the string as a literal `LIKE` parameter and returns `Showing 0 complaints (0 total)` (`CD-LAB-04` fixed).

![Figure 41: Generic authentication failure banner](../evidence/remediation/screenshots/rem-07-generic-auth-failure.png)  
**Figure 41: Phase 5 Remediation (`evidence/remediation/screenshots/rem-07-generic-auth-failure.png`).** Probing a nonexistent email (`nonexistent.probe@campus.edu`) displays the uniform `"Invalid email or password."` banner after executing `verifyDummyPassword` (`CD-LAB-05` fixed).

![Figure 42: Sliding-window 429 login rate-limit banner](../evidence/remediation/screenshots/rem-08-auth-rate-limit.png)  
**Figure 42: Phase 5 Remediation (`evidence/remediation/screenshots/rem-08-auth-rate-limit.png`).** On the 6th rapid failed login attempt for the same `(ip, email)` pair within 60 seconds, `LoginRateLimiter` returns `429 RATE_LIMITED` (`"Too many attempts. Please wait 60 seconds and try again."`) (`CD-LAB-05` fixed).

![Figure 43: Normal legitimate login and student dashboard access](../evidence/remediation/screenshots/rem-09-normal-login-dashboard.png)  
**Figure 43: Phase 5 Remediation (`evidence/remediation/screenshots/rem-09-normal-login-dashboard.png`).** Because rate limiting is keyed per `(ip, email)` failure composite, legitimate sign-in by `student1@campus.edu` succeeds immediately and loads the student dashboard.

<div style="page-break-after: always;"></div>

---

## 9. INDEPENDENT SECURITY VERIFICATION (PHASE 6)

### 9.1 Independent Revalidation of the Five Attack Vectors
In Phase 6, an independent verification runner (`tests/security/phase6-independent-verification.ts`) and a dedicated Playwright Chromium suite (`tests/e2e/phase6-security-verification.spec.ts`) were executed without modifying any application or lab source files. Table 17 records the nine independent test assertions (`P6-*`) from `evidence/phase-6/SECURITY-TEST-EXECUTION-REGISTER.md`.

**Table 17: Phase 6 independent security test execution register (`P6-*`)**

| Test ID | Security Control / Vulnerability | Target Environment | Verification Procedure | Observed Actual Result | Status |
| :---: | :--- | :--- | :--- | :--- | :---: |
| `P6-CD-LAB-01` | `CD-LAB-01` (BOLA / IDOR) | Lab (`:4001`) & Secure (`:4000`) | Replay `GET /complaints/:id` across Student 2, unassigned Faculty, cross-dept HOD, and Admin | Lab: `200`; Secure: Student2=`404`, Fac=`404`, CrossHod=`404`, Admin=`403` (zero data leaked) | **PASS** |
| `P6-CD-LAB-02` | `CD-LAB-02` (BFLA) | Lab (`:4001`) & Secure (`:4000`) | Replay `POST /assign` as Student & Faculty, inspect SQLite row, then `POST /assign` as CSE HOD | Lab: `200` (mutated); Secure: Student=`403`, Faculty=`403` (DB unchanged), CSE HOD=`200` | **PASS** |
| `P6-CD-LAB-03` | `CD-LAB-03` (Stored XSS) | Lab (`:4001`) & Secure (`:4000`/`:5173`) | Submit `#xss-marker` + `<script>` payload; inspect Lab HTML vs. Secure JSON, CSP & Playwright DOM | Lab: raw HTML (`CSP=false`); Secure: `201` JSON, `CSP script-src 'self'`, DOM `#xss-marker` count = `0` | **PASS** |
| `P6-CD-LAB-04` | `CD-LAB-04` (SQL Injection) | Lab (`:4001`) & Secure (`:4000`) | Replay boolean tautology `NoSuchKeyword12345' OR '1'='1` against search endpoints | Lab: returned `4` rows; Secure: returned `0` rows (bound parameter) | **PASS** |
| `P6-CD-LAB-05` | `CD-LAB-05` (User Enum & Rate Limit) | Lab (`:4001`) & Secure (`:4000`) | Compare unknown, wrong-password, and suspended errors; execute 6-request login burst | Lab: `"User not found"` vs. `"Wrong password"`; Secure: identical `401` + burst `[401,401,401,401,401,429]` | **PASS** |
| `P6-CTRL-SESS` | Session Rotation & Idle Expiry | Secure (`:4000`) | Re-login presenting existing session cookie; advance simulated clock `+31` minutes | Prior cookie rotated & revoked (`401`); idle-expired session rejected (`401`) | **PASS** |
| `P6-CTRL-CSRF-VAL` | CSRF, Origin, UUID & `100kb` Limit | Secure (`:4000`) | Send missing CSRF, foreign `Origin`, non-UUID param, and `120 KB` JSON payload | `CSRF=403`, `Origin=403`, `UUID=400`, `Oversized=413` | **PASS** |
| `P6-CTRL-BROWSER` | Helmet Headers & Safe React DOM | Secure (`:4000`) & `apps/web/src` | Inspect live HTTP headers and scan all `.ts`/`.tsx` files in `apps/web/src` for HTML sinks | `CSP`, `nosniff`, `DENY`, `Referrer-Policy` verified; `dangerousHtmlHits = 0` | **PASS** |
| `P6-ISOLATION` | Vulnerable Lab Isolation Gates | `loadLabConfig` & Secure (`:4000`) | Test missing flag, `NODE_ENV=production`, `HOST=0.0.0.0`, `/lab/*` on `:4000`, and import scan | All 3 bad configs threw `[LAB FATAL]`; `/lab/*` on `:4000` -> `404`; cross-imports = `0` | **PASS** |

---

### 9.2 Verification of Additional Defense-in-Depth Controls
Table 18 summarises the thirteen defense-in-depth control verifications recorded in `evidence/phase-6/SECURITY-CONTROL-MATRIX.md`, and Figures 44 through 47 show the four independent Phase 6 browser screenshots (`evidence/phase-6/screenshots/p6-01..04-*.png`).

**Table 18: Phase 6 defense-in-depth security control verification matrix**

| # | Control Domain | Verified Security Property | Evidence Reference | Verdict |
| :---: | :--- | :--- | :--- | :---: |
| 1 | Authentication | Identical `401` response body across unknown, wrong-password, and suspended accounts | `revalidation-05-auth.json` | **PASS** |
| 2 | Authentication | Sliding-window `429` rate limit after `5` email+IP failures (`Retry-After` set) | `revalidation-05-auth.json`, `p6-02` | **PASS** |
| 3 | Cryptographic KDF | Async `scrypt` (`N=16384, r=8, p=1, keylen=64`) + `verifyDummyPassword` parity | `tests/unit/auth-crypto.test.ts` | **PASS** |
| 4 | Session Hygiene | 256-bit random token, SHA-256 hashed in SQLite, `HttpOnly; SameSite=Strict; Path=/` | `controls-verification.json` | **PASS** |
| 5 | Anti-Fixation & Logout | Prior session cookie revoked on re-login (`401`); logout sets `revoked_at` (`401`) | `controls-verification.json` | **PASS** |
| 6 | Session Timeouts | Deterministic 30-minute idle timeout (`401` at `+31m`) and 8-hour absolute cap | `tests/unit/session-lifecycle.test.ts` | **PASS** |
| 7 | Object/Dept Scoping | SQL predicates enforce student ownership, faculty assignment, and HOD department | `revalidation-01-bola.json`, `p6-03` | **PASS** |
| 8 | Function RBAC | `requireHod`, `requireAdmin`, `requireStudent`, `rejectAdminRoutine` enforced on server | `revalidation-02-bfla.json` | **PASS** |
| 9 | CSRF & Origin | Missing/forged `X-CSRF-Token` -> `403`; foreign `Origin` -> `403` | `controls-verification.json` | **PASS** |
| 10 | Validation & Size | Zod `4.6.7` `.strict()` rejects unknown keys (`400`); invalid UUID -> `400`; `>100kb` -> `413` | `controls-verification.json` | **PASS** |
| 11 | Browser & XSS | React JSX contextual encoding (`0` `dangerouslySetInnerHTML`) + Helmet CSP (`script-src 'self'`) | `revalidation-03-xss.json`, `p6-01` | **PASS** |
| 12 | SQL Parameterization | 100% bound `?` parameters (`0` SQL template interpolations in `apps/api/src/db/`) + `escapeLikePattern` | `revalidation-04-sqli.json`, `p6-04` | **PASS** |
| 13 | Audit & Transactions | Append-only `ABORT` triggers on `audit_events` & `complaint_status_history`; `BEGIN IMMEDIATE` rollback | `tests/unit/db-integrity.test.ts` | **PASS** |

![Figure 44: Phase 6 independent browser verification of inert XSS DOM rendering](../evidence/phase-6/screenshots/p6-01-secure-xss-inert-dom.png)  
**Figure 44: Phase 6 Independent Verification (`evidence/phase-6/screenshots/p6-01-secure-xss-inert-dom.png`).** Confirms `<b id="xss-marker">...</b><script>...` is displayed as inert text with `0` `#xss-marker` DOM nodes and `0` console executions.

![Figure 45: Phase 6 independent browser verification of login rate limiting](../evidence/phase-6/screenshots/p6-02-secure-auth-rate-limit.png)  
**Figure 45: Phase 6 Independent Verification (`evidence/phase-6/screenshots/p6-02-secure-auth-rate-limit.png`).** Confirms the 6th rapid failed login attempt triggers `429` throttling in the browser.

![Figure 46: Phase 6 independent browser verification of cross-student BOLA denial](../evidence/phase-6/screenshots/p6-03-secure-bola-denied.png)  
**Figure 46: Phase 6 Independent Verification (`evidence/phase-6/screenshots/p6-03-secure-bola-denied.png`).** Confirms `student2@campus.edu` is denied access (`404`) when navigating to Student 1's complaint URL.

![Figure 47: Phase 6 independent browser verification of SQLi literal search](../evidence/phase-6/screenshots/p6-04-secure-sqli-literal-search.png)  
**Figure 47: Phase 6 Independent Verification (`evidence/phase-6/screenshots/p6-04-secure-sqli-literal-search.png`).** Confirms the boolean SQLi tautology string returns `Showing 0 complaints` in the student search filter.

---

### 9.3 Vulnerable Lab Isolation Verification & Supply-Chain Audit
Table 19 records the seven isolation checks verified in `evidence/phase-6/ISOLATION-VERIFICATION.md`. Additionally, in Phase 2.6, `@campusdesk/shared` and `@campusdesk/api` were migrated from `zod@3.24.2` to **`zod@4.6.7`** (`evidence/dependencies/zod-migration-report.md`), resolving `GHSA-mrhx-c7xc-m3w5` and achieving **`0` vulnerabilities** in `npm audit --omit=dev`.

**Table 19: Phase 6 vulnerable lab isolation verification results**

| Isolation Requirement | Verification Method | Observed Result | Status |
| :--- | :--- | :--- | :---: |
| `CAMPUSDESK_LAB_MODE=true` required | Call `loadLabConfig({ HOST: '127.0.0.1', NODE_ENV: 'development' })` | Threw `[LAB FATAL]` | **PASS** |
| Blocked in production mode | Call `loadLabConfig({ HOST: '127.0.0.1', CAMPUSDESK_LAB_MODE: 'true', NODE_ENV: 'production' })` | Threw `[LAB FATAL]` | **PASS** |
| Loopback-only host binding | Call `loadLabConfig({ HOST: '0.0.0.0', CAMPUSDESK_LAB_MODE: 'true', NODE_ENV: 'development' })` | Threw `[LAB FATAL]` | **PASS** |
| Separate SQLite database files | Inspect runtime configurations (`data/campusdesk-secure.db` vs. `data/campusdesk-lab.db`) | Separate files & handles | **PASS** |
| Separate cookies and secrets | Compare `Set-Cookie` headers (`campusdesk_session` vs. `campusdesk_lab_session`) | Cross-replay rejected (`401`) | **PASS** |
| No `/lab/*` routes on Secure API | Send `GET /lab/api/complaints/:id` to Secure API (`:4000`) | Returned `404 NOT_FOUND` | **PASS** |
| Zero cross-imports into Secure App | Scan all source files in `apps/api/src/` and `apps/web/src/` for `lab/vulnerable` | `0` matches found | **PASS** |

<div style="page-break-after: always;"></div>

---

## 10. RESULTS AND DISCUSSION

### 10.1 Static Typecheck, Production Build and Dependency Audit
Table 20 records the build, static typecheck, and production dependency audit results executed in Phase 6 (`evidence/phase-6/REGRESSION-RESULTS.md`).

**Table 20: Static typecheck, production build, and `npm audit --omit=dev` results**

| Verification Gate | Command Executed | Scope Covered | Observed Output | Exit Code |
| :--- | :--- | :--- | :--- | :---: |
| **TypeScript Typecheck** | `npm run typecheck` | `@campusdesk/shared`, `@campusdesk/api`, `@campusdesk/web` | `0` type errors across all 3 workspaces | `0` |
| **Production Bundle Build** | `npm run build` | `tsc` + Vite `6.4.6` (`173` modules transformed in `2.71s`) | Built `packages/shared/dist`, `apps/api/dist`, `apps/web/dist` | `0` |
| **Production Dependency Audit** | `npm audit --omit=dev` | Production dependency graph (`express`, `helmet`, `better-sqlite3`, `zod@4.6.7`, `react`) | `found 0 vulnerabilities` | `0` |

---

### 10.2 Execution Results by Suite (Kept Strictly Separated)
Because unit tests, API integration tests, comparative lab tests, security regression tests, and Playwright Chromium E2E suites operate at different layers, their counts are reported separately in Table 21 and Table 22 rather than merged into an artificial total.

**Table 21: Node.js unit, API integration, lab comparative, and security regression results**

| Suite Name | Command | Test Files / Suites | Tests Passed | Tests Failed | Duration | Exit Code |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **Unit Test Suite** (`auth-crypto`, `db-integrity`, `schemas-strict`, `session-lifecycle`, `state-machine`, `zod4-migration-regression`) | `npm run test:unit` | 6 files / 7 suites | **46** | **0** | `0.80s` | `0` |
| **API Integration Suite** (`auth`, `authorization`, `complaints`, `security-controls`) | `npm run test:api` | 4 files / 4 suites | **27** | **0** | `4.39s` | `0` |
| **Isolated Lab Comparative Suite** (`lab-vulnerabilities.test.ts`: `LAB-01..09`) | `npm run test:lab` | 1 file / 1 suite | **8** | **0** | `1.41s` | `0` |
| **Phase 5 Security Remediation Suite** (`remediation-regression.test.ts`: `REM-01..05`) | `npm run test:security` | 1 file / 1 suite | **5** | **0** | `1.85s` | `0` |
| **Phase 6 Independent Verification Runner** (`phase6-independent-verification.ts`: `P6-*`) | `npx tsx tests/security/phase6-independent-verification.ts` | 1 runner / 9 checks | **9** | **0** | `~4.00s` | `0` |

**Table 22: Playwright Chromium end-to-end and visual verification suite results**

| Playwright Spec File | Command | Scenarios Verified | Tests Passed | Tests Failed | Duration | Exit Code |
| :--- | :--- | :--- | :---: | :---: | :---: | :---: |
| `tests/e2e/role-journeys.spec.ts` | `npx playwright test tests/e2e/role-journeys.spec.ts` | `UI-01a` (Student -> HOD -> Faculty -> Student lifecycle & internal note isolation) & `UI-01b` (Admin governance, routine denial & audited support read) | **2** | **0** | `13.8s` | `0` |
| `tests/e2e/capture-evidence.spec.ts` | `npx playwright test tests/e2e/capture-evidence.spec.ts` | Phase 2.5 15-screenshot UI & baseline security verification | **1** | **0** | `15.4s` | `0` |
| `tests/e2e/capture-lab-evidence.spec.ts` | `npx playwright test tests/e2e/capture-lab-evidence.spec.ts` | Phase 3 isolated lab 6-screenshot demonstration (`CD-LAB-01..05`) | **1** | **0** | `10.1s` | `0` |
| `tests/e2e/capture-vapt-evidence.spec.ts` | `npx playwright test tests/e2e/capture-vapt-evidence.spec.ts` | Phase 4 VAPT 5-screenshot PoC capture (`vapt-01..05`) | **1** | **0** | `9.7s` | `0` |
| `tests/e2e/security-remediation.spec.ts` | `npx playwright test tests/e2e/security-remediation.spec.ts` | Phase 5 attack-reproduction & 9-screenshot remediation verification (`rem-01..09`) | **1** | **0** | `11.5s` | `0` |
| `tests/e2e/phase6-security-verification.spec.ts` | `npx playwright test tests/e2e/phase6-security-verification.spec.ts` | Phase 6 independent browser DOM XSS, rate-limit, SQLi & BOLA verification (`p6-01..04`) | **1** | **0** | `11.1s` | `0` |

---

### 10.3 Discussion of Defense-in-Depth Effectiveness
1. **Measurable Control Effectiveness:** Because every test suite runs the exact same attack probe against both `:4001` (Lab) and `:4000` (Secure), the tests cannot pass vacuously: `LAB-01..05`, `REM-01..05`, and `P6-CD-LAB-01..05` prove that the probe genuinely triggers the vulnerability when the control is absent and fails safely when the control is active.
2. **State and DOM Verification Over Status-Code Checks:** Rather than merely asserting HTTP status codes, the suites verify underlying security invariants—inspecting the SQLite `complaints` row after denied `POST /assign` attempts (`status === 'submitted'`, `assigned_to === null`), querying the live Chromium DOM (`locator('#xss-marker').count() === 0`) and console listener for Stored XSS, and attempting SQLite `UPDATE`/`DELETE` statements against `audit_events` to confirm engine-level `ABORT` triggers.

<div style="page-break-after: always;"></div>

---

## 11. LIMITATIONS, RISK ASSESSMENT AND FUTURE ENHANCEMENTS

### 11.1 Documented Architectural Limitations
While no unresolved vulnerabilities were found within the tested local scope of the secure application, four architectural constraints are documented transparently (`evidence/phase-6/FINDINGS-AND-LIMITATIONS.md`):
1. **In-Memory Rate Limiter State:** `LoginRateLimiter` stores sliding-window timestamp arrays in process memory (`Map<string, number[]>`). In a multi-node horizontally scaled deployment, an attacker load-balanced across `N` worker instances could multiply the effective threshold unless counters are externalized to Redis.
2. **Non-Mathematical Constant-Time Authentication:** Executing `verifyDummyPassword` (`scrypt`) + `crypto.timingSafeEqual` eliminates the gross early-return timing gap (where an unknown user skips `scrypt` entirely), but V8 garbage collection, SQLite index lookup latency, and OS scheduling mean strict mathematical constant time is not guaranteed. Online statistical timing attacks are bounded in practice by the `5`-failure `(ip, email)` rate limit.
3. **Plain-Text Grievance Storage (Downstream Consumer Consideration):** Complaint subjects, descriptions, and comments are validated for length/type and stored as raw text (`REM-03`), relying on React JSX contextual encoding and `application/json` (`nosniff` + CSP) at render time. If a future module exports raw complaint text into an unescaped HTML email template or PDF generator without contextual encoding, stored markup could become active in that downstream consumer.
4. **Local HTTP Development vs. Production TLS Enforcement:** In local `127.0.0.1` HTTP mode (`CAMPUSDESK_TLS=false`), the `Secure` cookie flag and `Strict-Transport-Security` (HSTS) header are disabled so local HTTP browsers can send `campusdesk_session`; both must be enabled via `CAMPUSDESK_TLS=true` (`npm run start:https`) or a TLS-terminating reverse proxy before any non-loopback deployment.

---

### 11.2 Threat and Risk Register for Production Deployment (`L x I`)
To evaluate what would be required before deploying a derivative of CampusDesk on a campus network with real student data, Table 23 scores residual deployment threats using a NIST SP 800-30 style `Likelihood (1–5) x Impact (1–5)` risk matrix (`20–25` Critical, `12–19` High, `6–11` Medium, `1–5` Low).

**Table 23: NIST SP 800-30 style threat and risk register (`Likelihood x Impact`) for production deployment**

| Risk ID | Threat Scenario in a Real Campus Deployment | Architectural Limitation / Gap Exploited | Affected Asset | L | I | Score & Rating | Evidence / Source Reference |
| :---: | :--- | :--- | :--- | :---: | :---: | :---: | :--- |
| **T1** | Session interception over unencrypted campus Wi-Fi if deployed without TLS | `Secure` cookie flag and HSTS are conditional on `CAMPUSDESK_TLS=true` | `campusdesk_session` bearer cookie | 3 | 4 | **12 High** | `apps/api/src/config/security.ts`, `securityHeaders.ts` |
| **T2** | Compromised HOD or Admin password used from a new IP (no second factor) | Single-factor password authentication (no WebAuthn/TOTP MFA for privileged roles) | HOD & Admin accounts | 3 | 4 | **12 High** | `apps/api/src/modules/auth/routes.ts` |
| **T3** | Distributed credential stuffing across multiple API worker nodes | `LoginRateLimiter` state is stored in per-process memory `Map` rather than shared Redis | `POST /api/auth/login` | 2 | 4 | **8 Medium** | `apps/api/src/middleware/rateLimit.ts` |
| **T4** | Stored HTML/script in complaint text rendered by a future non-React export (e.g., HTML email/PDF) | Raw text stored in SQLite; safe in React SPA via JSX encoding, but downstream consumers must encode | `complaints.description`, `comments.body` | 2 | 4 | **8 Medium** | `REM-03`, `apps/api/src/db/complaintRepo.ts` |
| **T5** | Host-level administrator or stolen disk backup reads unencrypted SQLite file | SQLite database file (`data/campusdesk-secure.db`) is not encrypted at rest (no SQLCipher / KMS) | All tables in `campusdesk-secure.db` | 2 | 4 | **8 Medium** | `apps/api/src/db/connection.ts` |
| **T6** | Direct file-level tampering with `audit_events` by a host root user | SQLite `ABORT` triggers block app-connection `UPDATE`/`DELETE`, but rows lack an external SIEM hash chain | `audit_events` forensic log | 1 | 4 | **4 Low** | `database/migrations/001_initial_schema.sql` |
| **T7** | Micro-timing statistical analysis of login responses within rate-limit window | `verifyDummyPassword` runs `scrypt`, but SQLite lookup & GC introduce sub-millisecond variance | User directory emails | 1 | 2 | **2 Low** | `apps/api/src/utils/password.ts` |

---

### 11.3 Prioritized Hardening Roadmap and Future Enhancements
Table 24 maps concrete engineering enhancements to each deployment risk (`T1`–`T7`), aligned with OWASP ASVS 4.0.3 and ISO/IEC 27001:2022 Annex A controls.

**Table 24: Prioritized hardening roadmap mapped to OWASP ASVS and ISO/IEC 27001:2022**

| Priority | Hardening Enhancement (Future Work) | Mitigates | Control Type | Standard Reference |
| :---: | :--- | :---: | :---: | :--- |
| **P1 (Pre-Deployment)** | Enforce TLS everywhere (`CAMPUSDESK_TLS=true`), enable HSTS (`max-age=31536000; includeSubDomains`), rename cookie to `__Host-campusdesk_session`, and strip `lab/` from production build artifacts | **T1** | Preventive | OWASP ASVS V3.4, V9.1; ISO 27001 A.8.24 |
| **P1 (Pre-Deployment)** | Add WebAuthn / Passkey or TOTP Multi-Factor Authentication (MFA) for `hod`, `admin`, and `admin.support` roles | **T2** | Preventive | OWASP ASVS V2.8; ISO 27001 A.8.5 |
| **P2 (Short Term)** | Externalize `LoginRateLimiter` sliding-window counters to Redis for multi-instance horizontal scaling | **T3, T7** | Preventive | OWASP ASVS V2.2.1; ISO 27001 A.8.6 |
| **P2 (Short Term)** | Enforce context-specific output encoding on any future email/PDF export pipeline and add CI pipeline gates running `npm run test:security`, Semgrep, Gitleaks, and `npm audit --omit=dev` on every pull request | **T4** | Preventive & Detective | OWASP ASVS V5.3, V14.2; ISO 27001 A.8.28 |
| **P3 (Medium Term)** | Encrypt SQLite at rest (SQLCipher with KMS-managed key) and add a cryptographic SHA-256 `prev_hash -> row_hash` chain to `audit_events` streamed to an external SIEM | **T5, T6** | Preventive & Detective | OWASP ASVS V6.1, V7.3; ISO 27001 A.8.15 |

<div style="page-break-after: always;"></div>

---

## 12. CONCLUSION

CampusDesk demonstrates the complete web application security engineering lifecycle from threat-informed architecture and full-stack implementation to controlled vulnerability reproduction, VAPT scoring, remediation, and independent verification:

1. **Secure-by-Default Full-Stack Implementation:** Built with React 19, Express 5, TypeScript 5.8, SQLite 3 (WAL), and patched Zod `4.6.7`, the secure build enforces salted asynchronous `scrypt` password hashing with dummy-hash parity, SHA-256 hashed 256-bit server-side sessions (`HttpOnly; SameSite=Strict`) that rotate on login and expire after 30 minutes idle or 8 hours absolute, per-session HMAC `X-CSRF-Token` validation, strict `Origin` allowlisting, three-tier RBAC/ABAC SQL scoping, parameterized queries with `LIKE` wildcard escaping, contextual React output encoding, Helmet CSP headers, sliding-window rate limiting, and append-only SQLite audit triggers.
2. **Controlled Vulnerability Laboratory & VAPT:** Five intentional weaknesses—`CD-LAB-01` BOLA (`CVSS v3.1 6.5`), `CD-LAB-02` BFLA (`5.4`), `CD-LAB-03` Stored XSS (`5.4`), `CD-LAB-04` SQL Injection (`5.3`), and `CD-LAB-05` User Enumeration & Unthrottled Authentication (`5.3`)—were isolated inside `lab/vulnerable/` on `127.0.0.1:4001` and validated with genuine HTTP traffic dossiers and Playwright browser captures.
3. **Comprehensive Independent Verification:** Across **46** unit tests, **27** API integration tests, **8** comparative lab tests, **5** Phase 5 remediation tests, **9** Phase 6 verification checks, **6** Playwright Chromium E2E test suites, and a **0-vulnerability** production dependency audit, every attack technique succeeded against the isolated lab and failed safely against the hardened application.

---

## 13. REFERENCES

1. **CampusDesk Project Repository & Technical Specifications.** `README.md`, `AGENTS.md`, `docs/ARCHITECTURE.md`, `docs/DATA_DICTIONARY.md`, `docs/PERMISSION_MATRIX.md`, `docs/API_CONTRACT.md`, `docs/SECURITY_DESIGN.md`, `docs/LAB_SAFETY.md`, `docs/TEST_PLAN.md`, `docs/TECHNICAL_DECISIONS.md`. (`https://github.com/krithick-rk/CampusDesk.git`)
2. **OWASP Foundation.** *OWASP Top 10:2021 — The Ten Most Critical Web Application Security Risks.* https://owasp.org/Top10/
3. **OWASP Foundation.** *OWASP API Security Top 10 — 2023 Edition (API1:2023 Broken Object Level Authorization, API3:2023 Broken Object Property Level Authorization, API5:2023 Broken Function Level Authorization).* https://owasp.org/API-Security/editions/2023/en/0x11-t10/
4. **OWASP Foundation.** *Application Security Verification Standard (ASVS) Version 4.0.3.* https://owasp.org/www-project-application-security-verification-standard/
5. **OWASP Foundation.** *OWASP Cheat Sheet Series (Authentication, Session Management, Cross-Site Request Forgery Prevention, SQL Injection Prevention, Cross-Site Scripting Prevention, Password Storage).* https://cheatsheetseries.owasp.org/
6. **MITRE Corporation.** *Common Weakness Enumeration (CWE):* CWE-79 (Cross-site Scripting), CWE-89 (SQL Injection), CWE-204 (Observable Response Discrepancy), CWE-285 (Improper Authorization), CWE-307 (Improper Restriction of Excessive Authentication Attempts), CWE-352 (Cross-Site Request Forgery), CWE-384 (Session Fixation), CWE-639 (Authorization Bypass Through User-Controlled Key), CWE-915 (Improperly Controlled Modification of Dynamically-Determined Object Attributes). https://cwe.mitre.org/
7. **FIRST.org, Inc.** *Common Vulnerability Scoring System v3.1: Specification Document.* https://www.first.org/cvss/v3.1/specification-document
8. **NIST.** *Special Publication 800-30 Rev. 1: Guide for Conducting Risk Assessments.* https://csrc.nist.gov/pubs/sp/800/30/r1/final
9. **ISO/IEC 27001:2022.** *Information security, cybersecurity and privacy protection — Information security management systems — Requirements.*
10. **Node.js Documentation.** *Crypto Module (`crypto.scrypt`, `crypto.timingSafeEqual`, `crypto.randomBytes`, `crypto.createHmac`).* https://nodejs.org/api/crypto.html
11. **Zod Documentation.** *Zod v4 TypeScript-First Schema Validation (`z.strictObject`, RFC 4122 UUIDv4).* https://zod.dev/
12. **Helmet.js Documentation.** *Setting HTTP Security Headers in Express.* https://helmetjs.github.io/
13. **SQLite Consortium.** *Write-Ahead Logging (WAL), Foreign Key Support, and Triggers.* https://www.sqlite.org/wal.html
14. **React Documentation.** *JSX Contextual Text Escaping and Security.* https://react.dev/
15. **Microsoft Playwright.** *Playwright End-to-End Browser Testing Framework.* https://playwright.dev/docs/intro

<div style="page-break-after: always;"></div>

---

## APPENDIX A: COMPLETE ROLE AND PERMISSION MATRIX

Table 25 summarises the server-authoritative permission matrix enforced across `apps/api/src/middleware/authorize.ts`, `apps/api/src/db/complaintRepo.ts`, and `apps/api/src/modules/admin/routes.ts`. (`●` = Permitted within scope; `○` = Permitted only with `support_access_enabled = 1`, mandatory `reason`, and fail-closed `audit_events` write; `—` = Denied with `403 FORBIDDEN` or `404 NOT_FOUND`).

**Table 25: Complete role and permission matrix (`student`, `faculty`, `hod`, `admin`, `admin_support`)**

| Capability / API Operation | Endpoint | Student | Faculty | HOD | Admin | Admin (Support) |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| Authenticate, inspect own session & rotate CSRF token | `POST /api/auth/login`, `GET /api/me`, `/api/auth/csrf` | ● | ● | ● | ● | ● |
| Submit a new grievance (`CD-YYYY-NNNN`) | `POST /api/complaints` | ● | — | — | — | — |
| List & search own submitted grievances | `GET /api/complaints` (`WHERE created_by = ?`) | ● | — | — | — | — |
| List & search assigned department grievances | `GET /api/complaints` (`WHERE assigned_to = ? AND dept = ?`) | — | ● | — | — | — |
| List & search all grievances in own department | `GET /api/complaints` (`WHERE department_id = ?`) | — | — | ● | — | — |
| View complaint detail (scoped by ownership/assignment/dept) | `GET /api/complaints/:id` | ● | ● | ● | — (`403`) | — (`403`) |
| Post `student_visible` comment on scoped complaint | `POST /api/complaints/:id/comments` | ● | ● | ● | — | — |
| View or post `internal_staff` confidential triage notes | `GET /api/complaints/:id`, `POST /comments` | — (`403`/filtered) | ● | ● | — | ○ (read-only) |
| Update complaint priority / category metadata | `PATCH /api/complaints/:id` | — | — | ● (own dept) | — | — |
| Assign or reassign active department faculty to complaint | `POST /api/complaints/:id/assign` | — (`403`) | — (`403`) | ● (own dept) | — (`403`) | — (`403`) |
| Transition `submitted -> triaged` | `PATCH /api/complaints/:id/status` | — | — | ● (own dept) | — | — |
| Transition `assigned -> in_progress -> resolved` | `PATCH /api/complaints/:id/status` | — | ● (assigned) | ● (own dept) | — | — |
| Transition `resolved -> closed` or `reopened` (`<= 7` days) | `PATCH /api/complaints/:id/status` | ● (owner) | — | ● (own dept) | — | — |
| View department queue metrics & active department faculty | `GET /api/hod/metrics`, `GET /api/hod/faculty` | — | — | ● (own dept) | — | — |
| View & mark own notifications read | `GET /api/notifications`, `PATCH /:id/read` | ● (own) | ● (own) | ● (own) | ● (own) | ● (own) |
| Manage users, roles, departments, categories & system metrics | `/api/admin/users`, `/departments`, `/categories`, `/metrics` | — (`403`) | — (`403`) | — (`403`) | ● | ● |
| Inspect append-only security audit log (`audit_events`) | `GET /api/admin/audit-events` | — (`403`) | — (`403`) | — (`403`) | ● | ● |
| Exceptional read-only support complaint lookup (audited) | `GET /api/admin/support/complaints/:id?reason=...` | — (`403`) | — (`403`) | — (`403`) | — (`403`) | ○ |

<div style="page-break-after: always;"></div>

---

## APPENDIX B: AUTOMATED TEST CASE CATALOGUE AND VERIFICATION RESULTS

Table 26 catalogues the automated test identifiers across the unit, API integration, isolated lab, Phase 5 remediation, Phase 6 independent verification, and Playwright E2E suites. (`P` = Pass on Secure Build).

**Table 26: Complete automated test case catalogue and verification status**

| Test ID / Group | Suite Location | Security Property / Invariant Checked | Secure Build Result |
| :--- | :--- | :--- | :---: |
| `AUTH-03 / AUTH-04` (5 tests) | `tests/unit/auth-crypto.test.ts` | Versioned async `scrypt` (`N=16384,r=8,p=1,keylen=64`), 16B salt, malformed hash safety, dummy-hash parity, 256-bit token & SHA-256 digest, constant-time HMAC CSRF | **P (5/5)** |
| `DB-01 / DB-02 / AUD-04` (6 tests) | `tests/unit/db-integrity.test.ts` | Mandatory PRAGMAs (`WAL`, `foreign_keys=1`, `busy_timeout=5000`), 9 tables, `CHECK` & `ON DELETE RESTRICT` constraints, append-only `ABORT` triggers, `BEGIN IMMEDIATE` rollback & sequential `ticket_ref` | **P (6/6)** |
| `INPUT-01 / INPUT-02` (20 tests) | `tests/unit/schemas-strict.test.ts` | Error code mapping, RFC 4122 UUIDv4, boolean/int query parsing, ISO dates, 12–128 char password complexity, `.strict()` unknown-key rejection on Auth, Complaint, Comment, Assign, Admin & Audit schemas | **P (20/20)** |
| `AUTH-09` (4 tests) | `tests/unit/session-lifecycle.test.ts` | Exact 30-minute idle timeout boundary, 8-hour absolute timeout boundary, revoked/suspended session rejection, 60-second `last_seen_at` write throttle | **P (4/4)** |
| `FLOW-01 / FLOW-02` (4 tests) | `tests/unit/state-machine.test.ts` | All `7x7` state transitions, `7x5` `/status` endpoint transitions (blocking direct `assigned`), `4x5` role transition matrix, and exact 7-day reopen window | **P (4/4)** |
| `ZOD4-MIG-01..07` (7 tests) | `tests/unit/zod4-migration-regression.test.ts` | Patched `zod@4.6.7` UUIDv4, coercion, ISO date, password policy, `.strict()` schemas, `superRefine` cross-field invariants, and `ZodIssue` formatting | **P (7/7)** |
| `AUTH-01..08` (8 tests) | `tests/api/auth.test.ts` | Valid login + CSRF token, wrong password generic `401`, unknown email generic `401`, suspended user generic `401`, session ID rotation on re-login, logout revocation, expired session rejection, `429` rate limit | **P (8/8)** |
| `AUTHZ-01..10` (7 tests) | `tests/api/authorization.test.ts` | Student own (`200`) vs. peer (`404`) BOLA check, student status restriction (`403`), faculty assigned (`200`) vs. unassigned (`404`), HOD own dept (`200`) vs. cross-dept (`404`), cross-dept assign (`404`), non-admin (`403`), notification scoping | **P (7/7)** |
| `COMP-01..05` (5 tests) | `tests/api/complaints.test.ts` | Complaint creation (`CD-YYYY-XXXX`), parameterized search/filter listing, `internal_staff` comment confidentiality, full 7-state lifecycle, audited admin support access | **P (5/5)** |
| `CSRF-01..02`, `HEAD-01`, `INPUT-01..02`, `INJ-01`, `ERR-01` (7 tests) | `tests/api/security-controls.test.ts` | Missing/invalid `X-CSRF-Token` (`403`), disallowed `Origin` (`403`), Helmet CSP & headers, `.strict()` unknown-key rejection (`400`), invalid UUID (`400`), SQL metacharacter parameterization, safe generic error envelope | **P (7/7)** |
| `LAB-01..09` (8 tests) | `lab/tests/lab-vulnerabilities.test.ts` | Comparative verification of `CD-LAB-01..05` (exploitable on `:4001`, blocked on `:4000`), `/lab/*` `404` on `:4000`, `loadLabConfig` fail-closed gates, cookie/session isolation | **P (8/8)** |
| `REM-01..05` (5 tests) | `tests/security/remediation-regression.test.ts` | Phase 5 attack-reproduction regression for BOLA, BFLA (DB unchanged), Stored XSS + CSP, SQLi tautology + `%` wildcard, uniform auth + `429` + 60s window reset + logout | **P (5/5)** |
| `P6-*` (9 checks) | `tests/security/phase6-independent-verification.ts` | Phase 6 independent revalidation of `CD-LAB-01..05`, session rotation & 31m idle expiry, CSRF/Origin/UUID/`100kb` body cap (`413`), headers & 0 HTML sinks, lab isolation gates | **P (9/9)** |
| `UI-01a`, `UI-01b` + 5 visual specs (7 E2E tests) | `tests/e2e/*.spec.ts` | Playwright Chromium 4-role E2E journeys, internal note isolation, admin audited support access, and 39 genuine visual evidence captures | **P (7/7)** |

---

## APPENDIX C: HOW TO REPRODUCE THE SECURE BUILD, LAB BUILD AND TEST RESULTS

All commands execute strictly on the local loopback interface (`127.0.0.1`) using synthetic `@campus.edu` data. Listing 13 provides the complete command sequence to reproduce the application builds, test suites, VAPT probes, and dependency audit.

*Listing 13: Commands to reproduce the secure build, isolated lab build, and all verification suites*
```powershell
# 1. Install dependencies & prepare local .env from template
npm install
Copy-Item .env.example .env   # Configure CAMPUSDESK_SECURE_SECRET (>=32 chars) & CAMPUSDESK_SEED_PASSWORD

# 2. Seed and start the Hardened Secure Application (:5173 Web, :4000 API)
npm run db:reset:secure
npm run dev

# 3. Seed and start the Isolated Vulnerability Lab (:4001/lab — in a separate terminal)
npm run db:reset:lab
$env:CAMPUSDESK_LAB_MODE="true"; $env:NODE_ENV="development"; $env:HOST="127.0.0.1"; npm run dev:lab

# 4. Run static typecheck, production build, and Node.js verification suites
npm run typecheck
npm run build
npm run test:unit
npm run test:api
npm run test:lab
npm run test:security
npx tsx tests/security/phase6-independent-verification.ts

# 5. Run Playwright Chromium E2E and security verification suites
npx playwright test tests/e2e/role-journeys.spec.ts
npx playwright test tests/e2e/security-remediation.spec.ts
npx playwright test tests/e2e/phase6-security-verification.spec.ts

# 6. Verify zero production dependency vulnerabilities
npm audit --omit=dev
```

Synthetic demonstration accounts (`student1@campus.edu`, `student2@campus.edu`, `faculty1@campus.edu`, `hod.cse@campus.edu`, `hod.ece@campus.edu`, `admin@campus.edu`, `admin.support@campus.edu`) use the local `CAMPUSDESK_SEED_PASSWORD` configured in `.env`. They are synthetic educational credentials and must never be reused elsewhere.
