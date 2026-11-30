# CampusDesk — Vulnerability Lab & VAPT Evidence Index

> **Project:** CampusDesk: Secure University Student Services and Grievance Management System  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Phases Covered:** Phase 3 (Isolated Lab Implementation) & Phase 4 (Controlled VAPT Assessment)  
> **Target Environments:**
> - Isolated Laboratory: `http://127.0.0.1:4001` (`data/campusdesk-lab.db`, cookie: `campusdesk_lab_session`)
> - Secure Production API: `http://127.0.0.1:4000` (`data/campusdesk-secure.db`, cookie: `campusdesk_session`)
> **Date of Last Update:** November 30, 2026  

---

## 1. Master Evidence Architecture

This document catalogues all visual, technical, and automated evidence captured from the isolated CampusDesk Vulnerability Laboratory and the Phase 4 Controlled Vulnerability Assessment and Penetration Testing (VAPT). All demonstrations were executed using non-destructive synthetic fixtures in accordance with the ethical rules of engagement set forth in `docs/LAB_SAFETY.md`.

---

## 2. Phase 4 VAPT Assessment Evidence Dossiers & Traffic Logs

| Vulnerability ID | Vulnerability Classification | Raw HTTP Traffic Dossier | Detailed VAPT Report | Visual UI Screenshot | Verified Severity (CVSS v3.1) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **CD-LAB-01** | Broken Object Level Authorization (BOLA/IDOR) | [`lab/evidence/vapt/CD-LAB-01/raw-traffic.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/CD-LAB-01/raw-traffic.json) | [`CD-LAB-01-VAPT.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-01-VAPT.md) | [`vapt-01-bola-unauthorized-access.png`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png) | **6.5 (Medium)** |
| **CD-LAB-02** | Broken Function Level Authorization (BFLA) | [`lab/evidence/vapt/CD-LAB-02/raw-traffic.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/CD-LAB-02/raw-traffic.json) | [`CD-LAB-02-VAPT.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-02-VAPT.md) | [`vapt-02-bfla-student-assignment.png`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png) | **5.4 (Medium)** |
| **CD-LAB-03** | Stored Cross-Site Scripting (Stored XSS) | [`lab/evidence/vapt/CD-LAB-03/raw-traffic.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/CD-LAB-03/raw-traffic.json) | [`CD-LAB-03-VAPT.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-03-VAPT.md) | [`vapt-03-xss-dom-and-console.png`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png) | **5.4 (Medium)** |
| **CD-LAB-04** | SQL Injection (Read-Only Search) | [`lab/evidence/vapt/CD-LAB-04/raw-traffic.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/CD-LAB-04/raw-traffic.json) | [`CD-LAB-04-VAPT.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-04-VAPT.md) | [`vapt-04-sqli-tautology-results.png`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/screenshots/vapt-04-sqli-tautology-results.png) | **5.3 (Medium)** |
| **CD-LAB-05** | User Enumeration & Unthrottled Auth | [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/CD-LAB-05/raw-traffic.json) | [`CD-LAB-05-VAPT.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-05-VAPT.md) | [`vapt-05-auth-user-enum-comparison.png`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png) | **5.3 (Medium)** |

---

## 3. Master VAPT Reports & Verification Registries

1. **Master VAPT Summary:** [`lab/reports/VAPT_SUMMARY.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/VAPT_SUMMARY.md)
2. **VAPT Test Execution Register:** [`lab/reports/VAPT_EXECUTION_REGISTER.md`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/VAPT_EXECUTION_REGISTER.md) (12 live assertions: 5 confirmed vulnerable in lab, 5 confirmed secure in production, 2 isolation checks; 0 failures).
3. **Lab Boundary Isolation Audit:** [`lab/evidence/vapt/isolation-verification.json`](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/vapt/isolation-verification.json)

---

## 4. Phase 3 Baseline Laboratory Screenshots (Archival)

| ID | Filename | Vulnerability / Feature Demonstrated | Active Route | Synthetic Actor | CIA 3 Impact |
|---|---|---|---|---|---|
| **LAB-00** | [lab-01-dashboard.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-01-dashboard.png) | Vulnerability Lab Landing Page & Safety Banners | `/lab` | Anonymous / Overview | Lab Isolation & Safety Notice |
| **CD-LAB-01** | [lab-02-bola-idor.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-02-bola-idor.png) | Broken Object-Level Authorization (BOLA/IDOR) | `GET /lab/api/complaints/:id` | `student2@campus.edu` | Confidentiality & Tenant Separation |
| **CD-LAB-02** | [lab-03-bfla.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-03-bfla.png) | Broken Function-Level Authorization (BFLA) | `POST /lab/api/complaints/:id/assign` | `student1@campus.edu` | Integrity & Function Authorization |
| **CD-LAB-03** | [lab-04-stored-xss.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-04-stored-xss.png) | Stored Cross-Site Scripting (Unencoded DOM View) | `GET /lab/complaints/:id/view` | `student1@campus.edu` | Integrity & Client Execution |
| **CD-LAB-04** | [lab-05-sqli.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-05-sqli.png) | SQL Injection (Read-Only Bounded Search) | `GET /lab/api/complaints/search?q=...` | Anonymous / Any Client | Confidentiality & Data Filtering |
| **CD-LAB-05** | [lab-06-auth-enum.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-06-auth-enum.png) | User Enumeration & No Rate Limiting | `POST /lab/api/auth/login` | Attacker Probe | Authentication & Abuse Prevention |

---

## 5. Automated Test References
- **Lab Comparative Automated Suite:** `lab/tests/lab-vulnerabilities.test.ts` (8 automated test cases executed via `npm run test:lab`).
- **Live VAPT Evidence Collector:** `lab/tests/vapt-execution.ts` (12 automated test cases executed via `npx tsx lab/tests/vapt-execution.ts`).
- **Playwright VAPT Screenshot Suite:** `tests/e2e/capture-vapt-evidence.spec.ts` (Captured 5 high-resolution PNGs in Chromium).
