# Remediation Report: CD-LAB-01 — Broken Object-Level Authorization (BOLA / IDOR)

**Document Reference:** `CD-LAB-01-REMEDIATION`  
**Date:** 2026-11-30  
**Target Vulnerability:** `CD-LAB-01` (OWASP API1:2023 / CWE-639)  
**Verified CVSS v3.1 (Lab Finding):** `6.5 (Medium)` — `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N`  
**Status:** **REMEDIATED & VERIFIED IN SECURE APPLICATION** (Lab preserved intentionally vulnerable)

---

## 1. Original Vulnerability & Affected Endpoint
- **Vulnerable Lab Endpoint:** `GET /lab/api/complaints/:id` (`lab/vulnerable/routes/complaints.ts`)
- **Secure Counterpart:** `GET /api/complaints/:id` (`apps/api/src/modules/complaints/routes.ts` & `apps/api/src/db/complaintRepo.ts`)

## 2. Original Root Cause
The vulnerable laboratory implementation queried the `complaints` table solely by primary key (`WHERE c.id = ?`) without checking whether the authenticated caller owned the complaint (`created_by`), was assigned to it (`assigned_to`), or belonged to the same department (`department_id`).

## 3. Secure Implementation & Files Verified
- `apps/api/src/modules/complaints/routes.ts` (`GET /complaints/:id`)
- `apps/api/src/db/complaintRepo.ts` (`findScopedComplaintRow`, `listScopedComplaints`, `hydrateComplaintDetail`)
- `apps/api/src/middleware/authorize.ts` (`createRejectAdminRoutineComplaintsMiddleware`)
- `tests/security/remediation-regression.test.ts` (`REM-01`)
- `tests/e2e/security-remediation.spec.ts`

### Description of the Fix
1. **Database-Level Ownership & Role Scoping:** `findScopedComplaintRow` enforces authorization directly inside SQL:
   - `student`: `WHERE c.id = ? AND c.created_by = ?`
   - `faculty`: `WHERE c.id = ? AND c.assigned_to = ? AND c.department_id = ?`
   - `hod`: `WHERE c.id = ? AND c.department_id = ?`
2. **Admin Routine Separation:** `createRejectAdminRoutineComplaintsMiddleware` rejects routine admin reads on `/api/complaints/:id` with `403 FORBIDDEN` (requiring the audited `/api/admin/support/complaints/:id` flow with `supportAccessEnabled` and mandatory `reason`).
3. **Uniform Denial & Internal Note Isolation:** Unauthorized requests receive `404 NOT_FOUND` (`"Complaint not found."`) without disclosing subject, description, ticket reference, or internal staff notes.

## 4. Before vs. After Behaviour
| Scenario | Vulnerable Lab (`:4001`) | Secure Application (`:4000`) |
| :--- | :--- | :--- |
| Student 2 requests Student 1's complaint | `200 OK` — Full grievance & email disclosed | `404 NOT_FOUND` — Zero data disclosed |
| Unassigned Faculty requests complaint | `200 OK` — Full grievance disclosed | `404 NOT_FOUND` — Zero data disclosed |
| Cross-department HOD requests complaint | `200 OK` — Full grievance disclosed | `404 NOT_FOUND` — Zero data disclosed |
| Student 1 requests own complaint | `200 OK` — Permitted | `200 OK` — Permitted |

## 5. Verification & Evidence
- **Security Regression Test:** `REM-01` in `tests/security/remediation-regression.test.ts` (**PASS**)
- **Playwright E2E Verification:** `tests/e2e/security-remediation.spec.ts` (**PASS**)
- **Screenshots:**
  - Permitted student access: [`rem-01-student-permitted-access.png`](./screenshots/rem-01-student-permitted-access.png)
  - Cross-student access denied: [`rem-02-cross-student-access-denied.png`](./screenshots/rem-02-cross-student-access-denied.png)

## 6. Remaining Limitations
None within the complaint detail and listing endpoints. All object-level lookups enforce SQL-level scoping.
