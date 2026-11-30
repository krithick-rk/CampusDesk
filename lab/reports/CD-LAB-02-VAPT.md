# VAPT Assessment Report: CD-LAB-02 — Broken Function-Level Authorization (BFLA)

**Document Reference:** `CD-LAB-02-VAPT`  
**Assessment Date:** 2026-11-30  
**Assessor:** DevSecOps Coordinator / VAPT Analyst  
**Target Host:** `http://127.0.0.1:4001` (Lab) vs `http://127.0.0.1:4000` (Secure API)  
**Status:** **CONFIRMED VULNERABLE IN LAB; FULLY MITIGATED IN SECURE PRODUCTION**  

---

## 1. Executive Summary

During the Phase 4 assessment, the administrative endpoint `POST /lab/api/complaints/:id/assign` was evaluated for function-level access control. The vulnerability was confirmed: an authenticated student (`student1@campus.edu`) successfully invoked the faculty assignment operation on unassigned ticket `CD-2026-0003`, mutating its status from `submitted` to `assigned` and delegating it to Dr. Priya Nair (`faculty1@campus.edu`). In academic grievance workflows, complaint triage and faculty assignment are privileged management capabilities reserved strictly for the Head of Department (HOD) or System Administrators.

The secure CampusDesk implementation enforces role-based access control via the `requireHod` middleware (`requireRole('hod', 'admin')`), immediately returning `HTTP 403 FORBIDDEN` when invoked by student or faculty sessions.

---

## 2. Technical Vulnerability Details

| Attribute | Specification |
| :--- | :--- |
| **Vulnerability Identifier** | `CD-LAB-02` |
| **CWE Classification** | [CWE-285: Improper Authorization](https://cwe.mitre.org/data/definitions/285.html) |
| **OWASP Classification** | [OWASP API Security Top 10:2023 API5 — Broken Function Level Authorization](https://owasp.org/API-Security/editions/2023/en/0xa5-broken-function-level-authorization/) |
| **Vulnerable Route** | `POST /lab/api/complaints/:id/assign` in `lab/vulnerable/routes/complaints.ts` |
| **Secure Counterpart** | `POST /api/complaints/:id/assign` in `apps/api/src/routes/complaints.ts` |
| **Authentication Required** | Yes (`campusdesk_lab_session` cookie) |
| **User Role Evaluated** | `student` (`student1@campus.edu`) |
| **Authorized Roles Bypassed** | `hod`, `admin` |
| **Affected State** | Workflow assignment (`assigned_to`) and ticket status (`status`) |

---

## 3. CVSS Severity Rating & Metric Rationales

### CVSS v3.1 Assessment (Verified)

- **Base Score:** **5.4** (Medium) — *Verified via FIRST.org CVSS v3.1 specification (`ISS = 0.3916`, `Impact = 2.5141`, `Exploitability = 2.8353`, `Roundup(2.5141 + 2.8353) = 5.4`)*
- **Vector String:** `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:L`

#### Metric Justifications
- **Attack Vector (AV: Network - N):** The endpoint is accessible over HTTP/REST network requests.
- **Attack Complexity (AC: Low - L):** Exploitation requires only sending a JSON body with `{ facultyId }` to the route.
- **Privileges Required (PR: Low - L):** Accessible by any authenticated student.
- **User Interaction (UI: None - N):** Executes without victim intervention.
- **Scope (S: Unchanged - U):** Impact remains within the complaint state transition workflow.
- **Confidentiality Impact (C: None - N):** The mutation confirms the assignment but does not dump confidential database contents.
- **Integrity Impact (I: Low - L):** Unauthorized modification of grievance triage workflow and ticket delegation.
- **Availability Impact (A: Low - L):** Can disrupt departmental complaint queues by reassigning tickets to inappropriate staff or interfering with pending escalations.

*(Note: CVSS v4.0 provisional score removed during Phase 5 review; CVSS v3.1 is the authoritative verified rating.)*

---

## 4. Controlled Proof-of-Concept & Reproduction Steps

### Test Credentials (Synthetic Only)
- **Caller Identity:** `student1@campus.edu` (Role: `student`, ID: `11111111-1111-4111-8111-000000000001`)
- **Target Complaint:** Ticket ID `11111111-1111-4111-8111-000000000003` (`CD-2026-0003`)
- **Target Faculty:** Dr. Priya Nair (`d1d2d3d4-3333-4333-8333-000000000001`)

### Step 1: Record Pre-Test State
```sql
SELECT id, ticket_ref, status, assigned_to FROM complaints 
WHERE id = '11111111-1111-4111-8111-000000000003';
-- Result: status = 'submitted', assigned_to = NULL
```

### Step 2: Execute Faculty Assignment as Student (Vulnerable Lab)
```http
POST /lab/api/complaints/11111111-1111-4111-8111-000000000003/assign HTTP/1.1
Host: 127.0.0.1:4001
Content-Type: application/json
Cookie: campusdesk_lab_session=[REDACTED]

{
  "facultyId": "d1d2d3d4-3333-4333-8333-000000000001"
}
```

**Observed Vulnerable Response:**
```http
HTTP/1.1 200 OK
Content-Type: application/json; charset=utf-8

{
  "success": true,
  "vulnerability": "CD-LAB-02: BFLA - Privileged assignment executed without HOD/Admin role authorization",
  "assignedBy": {
    "id": "11111111-1111-4111-8111-000000000001",
    "email": "student1@campus.edu",
    "displayName": "Student One",
    "role": "student"
  },
  "assignedTo": {
    "id": "d1d2d3d4-3333-4333-8333-000000000001",
    "display_name": "Dr. Priya Nair",
    "role": "faculty"
  },
  "complaintId": "11111111-1111-4111-8111-000000000003",
  "newStatus": "assigned"
}
```

### Step 3: Record Post-Test State
```sql
SELECT id, ticket_ref, status, assigned_to FROM complaints 
WHERE id = '11111111-1111-4111-8111-000000000003';
-- Result: status = 'assigned', assigned_to = 'd1d2d3d4-3333-4333-8333-000000000001'
```
*Note: Lab state was subsequently restored to `submitted`/`NULL` via synthetic rollback.*

---

## 5. Secure Counterpart Verification

The identical request was executed against the secure production server (`http://127.0.0.1:4000`):

```http
POST /api/complaints/11111111-1111-4111-8111-000000000003/assign HTTP/1.1
Host: 127.0.0.1:4000
Content-Type: application/json
Cookie: campusdesk_session=[REDACTED]
x-csrf-token: [REDACTED]

{
  "faculty_id": "d1d2d3d4-3333-4333-8333-000000000001"
}
```

**Observed Secure Response:**
```http
HTTP/1.1 403 Forbidden
Content-Type: application/json; charset=utf-8

{
  "success": false,
  "error": "Forbidden. Required role: hod"
}
```

**Root Cause Comparison:**
- **Vulnerable Code (`lab/vulnerable/routes/complaints.ts`):**
  ```typescript
  // Flaw: Only checks requireLabAuth; zero role inspection
  router.post('/:id/assign', requireLabAuth, (req, res) => { ... });
  ```
- **Secure Code (`apps/api/src/routes/complaints.ts`):**
  ```typescript
  // Secure: Mandates HOD or Administrator role on the route
  router.post('/:id/assign', requireAuth, requireHod, validateBody(assignComplaintSchema), ...);
  ```

---

## 6. Evidence References
- **Raw HTTP Traffic:** [`lab/evidence/vapt/CD-LAB-02/raw-traffic.json`](../evidence/vapt/CD-LAB-02/raw-traffic.json)
- **Detailed Evidence Dossier:** [`lab/evidence/vapt/CD-LAB-02/evidence.md`](../evidence/vapt/CD-LAB-02/evidence.md)
- **Screenshot:** [`lab/evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png`](../evidence/vapt/screenshots/vapt-02-bfla-student-assignment.png)
- **Automated Test ID:** `VAPT-02-LAB` & `VAPT-02-SEC` in `lab/reports/VAPT_EXECUTION_REGISTER.md`

---

## 7. Recommended Remediation (For Phase 5)
1. **Server-Authoritative RBAC Middleware:** Attach `requireRole('hod', 'admin')` middleware to all administrative triage, assignment, and status alteration endpoints.
2. **Department Scoping:** Enforce that the assigning HOD belongs to the same department as both the complaint and the assigned faculty member.
3. **Audit Trail Logging:** Record all assignment actions with actor user ID in `audit_events`.
