# CampusDesk Phase 5: Remediation Screenshot Index

**Date:** 2026-11-30  
**Target Environment:** Secure CampusDesk (`http://127.0.0.1:5173` & `http://127.0.0.1:4000`)  
**Capture Spec:** [`tests/e2e/security-remediation.spec.ts`](../../tests/e2e/security-remediation.spec.ts)

| # | Screenshot | Scenario Verified | Finding |
|---|---|---|---|
| 1 | [`rem-01-student-permitted-access.png`](./screenshots/rem-01-student-permitted-access.png) | Student 1 views own submitted complaint (`200 OK`) | CD-LAB-01 |
| 2 | [`rem-02-cross-student-access-denied.png`](./screenshots/rem-02-cross-student-access-denied.png) | Student 2 denied access to Student 1's complaint (`404 NOT_FOUND`) | CD-LAB-01 |
| 3 | [`rem-03-unauthorized-assignment-denied.png`](./screenshots/rem-03-unauthorized-assignment-denied.png) | Student 1 has no assignment UI and receives `403 FORBIDDEN` on `POST /assign` | CD-LAB-02 |
| 4 | [`rem-04-authorized-hod-assignment.png`](./screenshots/rem-04-authorized-hod-assignment.png) | Authorized CSE HOD assigns complaint to department faculty | CD-LAB-02 |
| 5 | [`rem-05-stored-xss-safe-rendering.png`](./screenshots/rem-05-stored-xss-safe-rendering.png) | Stored XSS payload rendered safely as literal text (`#xss-marker` count = 0) | CD-LAB-03 |
| 6 | [`rem-06-sqli-literal-search.png`](./screenshots/rem-06-sqli-literal-search.png) | Boolean SQLi payload treated as literal search text (0 results) | CD-LAB-04 |
| 7 | [`rem-07-generic-auth-failure.png`](./screenshots/rem-07-generic-auth-failure.png) | Nonexistent account returns generic `"Invalid email or password."` | CD-LAB-05 |
| 8 | [`rem-08-auth-rate-limit.png`](./screenshots/rem-08-auth-rate-limit.png) | Repeated failed logins trigger `429` rate-limit alert | CD-LAB-05 |
| 9 | [`rem-09-normal-login-dashboard.png`](./screenshots/rem-09-normal-login-dashboard.png) | Legitimate student login succeeds and loads dashboard | CD-LAB-05 |
