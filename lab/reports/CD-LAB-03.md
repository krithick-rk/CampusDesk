# Vulnerability Report: CD-LAB-03 — Stored Cross-Site Scripting (Stored XSS)

> **Vulnerability ID:** `CD-LAB-03`  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Target Environment:** CampusDesk Vulnerability Lab (`http://127.0.0.1:4001`)  
> **Affected Routes:** `POST /lab/api/complaints` & `GET /lab/complaints/:id/view` (`lab/vulnerable/ui/`)  
> **Severity:** High  
> **CVSS v3.1 Vector:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N` (Base Score: 5.4)  
> **OWASP Top 10:** A03:2021 — Injection (Stored XSS)  
> **CWE:** CWE-79: Improper Neutralization of Input During Web Page Generation  

---

## 1. Description & Technical Analysis

Stored Cross-Site Scripting occurs when untrusted user input is persisted in a datastore without proper sanitization and subsequently rendered into a web page without contextual HTML entity encoding or an effective Content Security Policy (CSP).

In `CD-LAB-03`, a student submits a complaint description containing HTML/script tags. An unencoded server-rendered HTML view (`lab/vulnerable/ui/view.ts`) directly interpolates the raw description into the page:
```html
<div class="description-box" id="complaint-description-content">
  ${complaint.description}
</div>
```
Because no CSP is configured to restrict inline scripts, the browser interprets and executes the injected tags within the victim user's session context.

---

## 2. Controlled Proof-of-Concept & Reproduction

### Prerequisites
- Lab server running on `http://127.0.0.1:4001`.
- Safe demonstration marker: `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>`.
- **Safety Guarantee:** Zero external callbacks, zero cookie exfiltration (`document.cookie`), zero keylogging.

### Reproduction Steps
1. Submit a complaint containing the demonstration marker:
   ```http
   POST /lab/api/complaints HTTP/1.1
   Host: 127.0.0.1:4001
   Content-Type: application/json
   Cookie: campusdesk_lab_session=<STUDENT_TOKEN>

   {
     "departmentId": "a1b2c3d4-1111-4111-8111-000000000001",
     "categoryId": "b1b2c3d4-2222-4222-8222-000000000001",
     "subject": "Lab Workstation Issue",
     "description": "<b id=\"xss-marker\" style=\"color:#ef4444;\">XSS_MARKER_ACTIVE</b><script>console.log(\"XSS Executed\");</script>",
     "priority": "high"
   }
   ```
2. Open the unencoded complaint view URL returned in the response:
   `http://127.0.0.1:4001/lab/complaints/:id/view`

### Observed Vulnerable Result
- The injected tag `<b id="xss-marker">` is parsed by the browser as an active DOM HTML element (not escaped text).
- The `<script>` tag executes immediately in the browser console.

---

## 3. Security Impact

- **Client-Side Execution:** An attacker could execute arbitrary scripts in an administrator's or faculty member's browser when they inspect the student complaint.
- **Session Hijacking / Defacement:** In an unhardened environment, XSS enables DOM defacement, phishing redirects, or session hijacking (though CampusDesk's `HttpOnly` cookie prevents raw JavaScript cookie access).

---

## 4. Remediation & Secure Architecture

In Secure Mode (`apps/web` & `apps/api`):
1. **Contextual Encoding:** React 19 Single Page Application contextualizes and escapes all user-supplied text nodes natively. `dangerouslySetInnerHTML` is strictly prohibited throughout the entire codebase.
2. **Defense-in-Depth CSP:** Helmet middleware enforces a restrictive Content-Security-Policy:
   ```http
   Content-Security-Policy: default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'
   ```
3. Verified in Phase 2.5: The identical injection payload rendered strictly as inert literal characters on screen with zero DOM element creation.

---

## 5. Evidence Reference

- Screenshot: [lab/evidence/screenshots/lab-04-stored-xss.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-04-stored-xss.png)
- Automated Test: `lab/tests/lab-vulnerabilities.test.ts` (Test Case: `LAB-03`)
