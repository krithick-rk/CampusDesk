# VAPT Assessment Report: CD-LAB-03 — Stored Cross-Site Scripting (Stored XSS)

**Document Reference:** `CD-LAB-03-VAPT`  
**Assessment Date:** 2026-11-30  
**Assessor:** DevSecOps Coordinator / VAPT Analyst  
**Target Host:** `http://127.0.0.1:4001` (Lab) vs `http://127.0.0.1:4000` (Secure API)  
**Status:** **CONFIRMED VULNERABLE IN LAB; FULLY MITIGATED IN SECURE PRODUCTION**  

---

## 1. Executive Summary

During the Phase 4 assessment, the complaint submission and viewing pipeline was evaluated for Cross-Site Scripting vulnerabilities. The vulnerability was confirmed: an intake route (`POST /lab/api/complaints`) accepted raw HTML markup without sanitization and stored it verbatim into SQLite. The dedicated viewer route (`GET /lab/complaints/:id/view`) subsequently interpolated the description directly into the HTML response without contextual entity encoding. Furthermore, the vulnerable server omitted the `Content-Security-Policy` (CSP) HTTP header. When loaded in a browser, the markup was rendered into the DOM (`#xss-marker`) and the inline script executed within the origin.

In contrast, the secure CampusDesk application implements defense-in-depth:
1. The frontend is a React 19 Single Page Application that binds model data via native JSX text node interpolation (`{complaint.description}`), which automatically contextualizes all user input as inert text.
2. The secure API enforces a strict Content Security Policy via Helmet (`default-src 'self'; script-src 'self'`), strictly prohibiting inline script execution.

---

## 2. Technical Vulnerability Details

| Attribute | Specification |
| :--- | :--- |
| **Vulnerability Identifier** | `CD-LAB-03` |
| **CWE Classification** | [CWE-79: Improper Neutralization of Input During Web Page Generation ('Cross-site Scripting')](https://cwe.mitre.org/data/definitions/79.html) |
| **OWASP Classification** | [OWASP Top 10:2021 A03 — Injection](https://owasp.org/Top10/A03_2021-Injection/) |
| **Vulnerable Route (Intake)** | `POST /lab/api/complaints` in `lab/vulnerable/routes/complaints.ts` |
| **Vulnerable Route (View)** | `GET /lab/complaints/:id/view` in `lab/vulnerable/ui/view.ts` |
| **Secure Counterpart** | React 19 Contextual Encoding (`apps/web`) & Helmet CSP (`apps/api`) |
| **Payload Used** | `<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>` |
| **CSP Header on Vulnerable View** | **ABSENT** |
| **CSP Header on Secure View** | **ENFORCED** (`default-src 'self'; script-src 'self'`) |

---

## 3. CVSS Severity Rating & Metric Rationales

### CVSS v3.1 Assessment (Verified)

- **Base Score:** **5.4** (Medium) — *Verified via FIRST.org CVSS v3.1 specification (`ISS = 0.3916`, `Impact = 2.7268`, `Exploitability = 2.2682`, `Roundup(1.08 * (2.7268 + 2.2682)) = 5.4`)*
- **Vector String:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:R/S:C/C:L/I:L/A:N`

#### Metric Justifications
- **Attack Vector (AV: Network - N):** Payload is delivered over HTTP REST API and viewed over HTTP browser connection.
- **Attack Complexity (AC: Low - L):** Straightforward unencoded HTML injection.
- **Privileges Required (PR: Low - L):** Requires authenticated student account to submit grievance (`PR:L` weight is `0.68` under `S:C`).
- **User Interaction (UI: Required - R):** Victim (such as faculty member or HOD triaging the complaint) must open the view URL.
- **Scope (S: Changed - C):** Execution occurs inside the victim's client browser environment, allowing the script to access the victim's DOM and local state.
- **Confidentiality Impact (C: Low - L):** Script can read rendered DOM content, active session metadata, and UI elements.
- **Integrity Impact (I: Low - L):** Script can modify page presentation, rewrite links, or trigger unauthorized in-session API calls.
- **Availability Impact (A: None - N):** Client-side execution does not impair server availability.

*(Note: CVSS v4.0 provisional score removed during Phase 5 review; CVSS v3.1 is the authoritative verified rating.)*

---

## 4. Controlled Proof-of-Concept & Reproduction Steps

### Test Payload (Harmless Educational Marker)
```html
<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>
```
*Strict compliance rule: Zero cookie theft, external callbacks, or persistent backdoors.*

### Step 1: Submit Malicious Grievance (Vulnerable Lab)
```http
POST /lab/api/complaints HTTP/1.1
Host: 127.0.0.1:4001
Content-Type: application/json
Cookie: campusdesk_lab_session=[REDACTED]

{
  "departmentId": "c1c2c3c4-1111-4111-8111-000000000001",
  "categoryId": "e1e2e3e4-1111-4111-8111-000000000001",
  "subject": "Lab Equipment Malfunction (XSS PoC)",
  "description": "<b id=\"xss-marker\" style=\"color:#ef4444;\">XSS_MARKER_ACTIVE</b><script>console.log(\"XSS Executed\");</script>"
}
```
**Response:** `HTTP 200 OK` returning generated `complaintId` and `viewUrl`.

### Step 2: Open Dedicated View URL (`/lab/complaints/:id/view`)
```http
GET /lab/complaints/[complaintId]/view HTTP/1.1
Host: 127.0.0.1:4001
```

**Observed Vulnerable HTML Response:**
```html
HTTP/1.1 200 OK
Content-Type: text/html; charset=utf-8

<!DOCTYPE html>
<html>
...
<div class="desc-box">
  <!-- VULNERABILITY (CD-LAB-03): Raw unescaped string interpolation -->
  <b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>
</div>
...
</html>
```

### Step 3: Browser Execution Verification
Using Playwright browser automation:
1. Element `#xss-marker` was located in the live DOM tree as a rendered HTML `<b>` node with red styling.
2. Console message `"XSS Executed"` was intercepted in the browser console listener.

---

## 5. Secure Counterpart Verification

In the secure production environment:
1. **Intake Processing:** The backend stores the complaint description.
2. **Secure Rendering:** The secure frontend (`apps/web/src/pages/ComplaintDetailPage.tsx`) renders the description using React JSX:
   ```tsx
   <p className="text-gray-700 whitespace-pre-wrap">{complaint.description}</p>
   ```
   React automatically encodes `<` as `&lt;` and `>` as `&gt;`, creating a text node rather than parsing HTML elements.
3. **HTTP Header Defense:** Helmet security middleware attaches:
   ```http
   Content-Security-Policy: default-src 'self'; script-src 'self'; object-src 'none';
   ```
   Even if an attacker bypassed JSX encoding, the browser's CSP parser refuses to execute any inline `<script>` blocks without a valid cryptographic nonce or hash.

---

## 6. Evidence References
- **Raw HTTP Traffic:** [`lab/evidence/vapt/CD-LAB-03/raw-traffic.json`](../evidence/vapt/CD-LAB-03/raw-traffic.json)
- **Detailed Evidence Dossier:** [`lab/evidence/vapt/CD-LAB-03/evidence.md`](../evidence/vapt/CD-LAB-03/evidence.md)
- **Screenshot:** [`lab/evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png`](../evidence/vapt/screenshots/vapt-03-xss-dom-and-console.png)
- **Automated Test ID:** `VAPT-03-LAB` & `VAPT-03-SEC` in `lab/reports/VAPT_EXECUTION_REGISTER.md`

---

## 7. Recommended Remediation (For Phase 5)
1. **Context-Aware Output Encoding:** Ensure all server-rendered HTML contexts encode special characters (`&`, `<`, `>`, `"`, `'`).
2. **Prohibit `dangerouslySetInnerHTML`:** Maintain absolute prohibition of `dangerouslySetInnerHTML` in React components displaying user complaints or comments.
3. **Enforce Restrictive CSP:** Maintain Helmet CSP with `script-src 'self'` and `object-src 'none'`.
4. **Cookie Security:** Enforce `HttpOnly` on session cookies so JavaScript execution cannot harvest authentication tokens.
