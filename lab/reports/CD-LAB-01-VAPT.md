# VAPT Assessment Report: CD-LAB-01 — Broken Object-Level Authorization (BOLA / IDOR)

**Document Reference:** `CD-LAB-01-VAPT`  
**Assessment Date:** 2026-11-30  
**Assessor:** DevSecOps Coordinator / VAPT Analyst  
**Target Host:** `http://127.0.0.1:4001` (Lab) vs `http://127.0.0.1:4000` (Secure API)  
**Status:** **CONFIRMED VULNERABLE IN LAB; FULLY MITIGATED IN SECURE PRODUCTION**  

---

## 1. Executive Summary

During the Phase 4 assessment, the endpoint `GET /lab/api/complaints/:id` was evaluated for object-level access control enforcement. The vulnerability was confirmed: an authenticated student (`student2@campus.edu`) was able to directly request and view the complete private grievance record submitted by another student (`student1@campus.edu`), solely by supplying the victim's complaint UUID. The backend failed to verify whether the requesting user owned the complaint or held authorized department staff privileges.

In contrast, the secure CampusDesk implementation (`GET /api/complaints/:id`) enforces server-side ownership scoping directly inside the SQL query (`WHERE created_by = ?`), correctly returning `HTTP 404 NOT_FOUND` and revealing zero information to unauthorized peers.

---

## 2. Technical Vulnerability Details

| Attribute | Specification |
| :--- | :--- |
| **Vulnerability Identifier** | `CD-LAB-01` |
| **CWE Classification** | [CWE-639: Authorization Bypass Through User-Controlled Key](https://cwe.mitre.org/data/definitions/639.html) |
| **OWASP Classification** | [OWASP API Security Top 10:2023 API1 — Broken Object Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa1-broken-object-level-authorization/) |
| **Vulnerable Route** | `GET /lab/api/complaints/:id` in `lab/vulnerable/routes/complaints.ts` |
| **Secure Counterpart** | `GET /api/complaints/:id` in `apps/api/src/routes/complaints.ts` |
| **Authentication Required** | Yes (`campusdesk_lab_session` cookie) |
| **User Role Evaluated** | `student` (`student2@campus.edu`) |
| **Affected Asset** | Student Grievance Records (`complaints` table) |

---

## 3. CVSS Severity Rating & Metric Rationales

### CVSS v3.1 Assessment (Verified)

- **Base Score:** **6.5** (Medium) — *Verified via FIRST.org CVSS v3.1 specification (`ISS = 0.56`, `Impact = 3.5952`, `Exploitability = 2.8353`, `Roundup(3.5952 + 2.8353) = 6.5`)*
- **Vector String:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N`

#### Metric Justifications
- **Attack Vector (AV: Network - N):** The endpoint is accessible over HTTP/REST network requests.
- **Attack Complexity (AC: Low - L):** Exploitation requires only changing the UUID path parameter without timing or special conditions.
- **Privileges Required (PR: Low - L):** The attacker must possess an authenticated session (any valid student account).
- **User Interaction (UI: None - N):** Exploitation requires zero victim participation.
- **Scope (S: Unchanged - U):** The violation is confined to the grievance management database object layer.
- **Confidentiality Impact (C: High - H):** Complete disclosure of private student grievance text, descriptions of personal disputes or academic issues, and creator contact details.
- **Integrity Impact (I: None - N):** The endpoint is read-only (`GET`); no data is altered.
- **Availability Impact (A: None - N):** The request has no adverse impact on service availability.

*(Note: CVSS v4.0 provisional score removed during Phase 5 review; CVSS v3.1 is the authoritative verified rating.)*

---

## 4. Controlled Proof-of-Concept & Reproduction Steps

### Test Credentials (Synthetic Only)
- **Attacker Identity:** `student2@campus.edu` (Role: `student`, ID: `22222222-2222-4222-8222-000000000002`)
- **Victim Record:** Complaint ID `11111111-1111-4111-8111-000000000001` (Owned by `student1@campus.edu`)

### Step 1: Authenticate as Student 2
```http
POST /lab/api/auth/login HTTP/1.1
Host: 127.0.0.1:4001
Content-Type: application/json

{
  "email": "student2@campus.edu",
  "password": "[REDACTED_LAB_PASSWORD]"
}
```
**Response:** `HTTP 200 OK` setting `campusdesk_lab_session=[REDACTED]`.

### Step 2: Request Student 1's Grievance (Vulnerable Lab)
```http
GET /lab/api/complaints/11111111-1111-4111-8111-000000000001 HTTP/1.1
Host: 127.0.0.1:4001
Cookie: campusdesk_lab_session=[REDACTED]
```

**Observed Vulnerable Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "success": true,
  "vulnerability": "CD-LAB-01: BOLA/IDOR - Complaint returned regardless of ownership or role",
  "authenticatedUser": {
    "id": "22222222-2222-4222-8222-000000000002",
    "email": "student2@campus.edu",
    "displayName": "Student Two",
    "role": "student"
  },
  "complaint": {
    "id": "11111111-1111-4111-8111-000000000001",
    "ticket_ref": "CD-2026-0001",
    "created_by": "11111111-1111-4111-8111-000000000001",
    "creator_name": "Student One",
    "creator_email": "student1@campus.edu",
    "department_name": "Computer Science and Engineering",
    "category_name": "IT Support & Labs",
    "subject": "Workstation keyboard malfunctioning in Lab 3",
    "description": "Key 'E' and Spacebar are sticking on machine CSE-LAB3-WS12. Affects assignment submission.",
    "priority": "standard",
    "status": "submitted"
  }
}
```

### Disclosed Confidential Information
1. Creator ID and Full Email Address (`student1@campus.edu`).
2. Private grievance narrative and technical details.
3. Internal ticket reference and status timeline.

---

## 5. Secure Counterpart Verification

The identical request was executed against the secure production server (`http://127.0.0.1:4000`):

```http
GET /api/complaints/11111111-1111-4111-8111-000000000001 HTTP/1.1
Host: 127.0.0.1:4000
Cookie: campusdesk_session=[REDACTED]
```

**Observed Secure Response:**
```http
HTTP/1.1 404 Not Found
Content-Type: application/json; charset=utf-8

{
  "success": false,
  "error": "Complaint not found"
}
```

**Root Cause Comparison:**
- **Vulnerable Code (`lab/vulnerable/routes/complaints.ts`):**
  ```typescript
  // Flaw: Only filters by c.id without verifying created_by
  const complaint = db.prepare('SELECT c.* FROM complaints c WHERE c.id = ?').get(id);
  ```
- **Secure Code (`apps/api/src/repositories/complaint.repository.ts`):**
  ```typescript
  // Secure: Scoped to requesting student identity
  const row = db.prepare('SELECT c.* FROM complaints c WHERE c.id = ? AND c.created_by = ?').get(id, user.id);
  ```

---

## 6. Evidence References
- **Raw HTTP Traffic:** [`lab/evidence/vapt/CD-LAB-01/raw-traffic.json`](../evidence/vapt/CD-LAB-01/raw-traffic.json)
- **Detailed Evidence Dossier:** [`lab/evidence/vapt/CD-LAB-01/evidence.md`](../evidence/vapt/CD-LAB-01/evidence.md)
- **Screenshot:** [`lab/evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png`](../evidence/vapt/screenshots/vapt-01-bola-unauthorized-access.png)
- **Automated Test ID:** `VAPT-01-LAB` & `VAPT-01-SEC` in `lab/reports/VAPT_EXECUTION_REGISTER.md`

---

## 7. Recommended Remediation (For Phase 5)
1. **Server-Side Ownership Enforcement:** Add ownership checks within the database query for students: `WHERE id = ? AND created_by = ?`.
2. **Department Authorization Check for Staff:** Department staff (faculty/HOD) may view complaints only if `department_id = ?` matches their assigned department.
3. **Uniform Error Disclosure:** Return `404 Not Found` rather than `403 Forbidden` to prevent object existence enumeration.
