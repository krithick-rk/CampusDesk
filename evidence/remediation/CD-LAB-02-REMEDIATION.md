# Remediation Report: CD-LAB-02 — Broken Function-Level Authorization (BFLA)

**Document Reference:** `CD-LAB-02-REMEDIATION`  
**Date:** 2026-11-30  
**Target Vulnerability:** `CD-LAB-02` (OWASP API5:2023 / CWE-285)  
**Verified CVSS v3.1 (Lab Finding):** `5.4 (Medium)` — `CVSS:3.1/AV:N/AC:L/PR:L/UI:N/S:U/C:N/I:L/A:L`  
**Status:** **REMEDIATED & VERIFIED IN SECURE APPLICATION** (Lab preserved intentionally vulnerable)

---

## 1. Original Vulnerability & Affected Endpoint
- **Vulnerable Lab Endpoint:** `POST /lab/api/complaints/:id/assign` (`lab/vulnerable/routes/complaints.ts`)
- **Secure Counterpart:** `POST /api/complaints/:id/assign` (`apps/api/src/modules/complaints/routes.ts` & `apps/api/src/modules/complaints/service.ts`)

## 2. Original Root Cause
The vulnerable laboratory route verified only that the caller held a session (`requireLabAuth`), omitting any server-side role check. Consequently, any authenticated student could invoke the privileged faculty-assignment endpoint and mutate ticket ownership and status.

## 3. Secure Implementation & Files Verified
- `apps/api/src/modules/complaints/routes.ts` (`POST /complaints/:id/assign`)
- `apps/api/src/modules/complaints/service.ts` (`assignComplaintService`)
- `apps/api/src/db/complaintRepo.ts` (`findDepartmentUserForAssignment`, `assignComplaintToFaculty`)
- `apps/api/src/middleware/authorize.ts` (`createRequireRolesMiddleware`)
- `tests/security/remediation-regression.test.ts` (`REM-02`)
- `tests/e2e/security-remediation.spec.ts`

### Description of the Fix
1. **Server-Authoritative RBAC Middleware:** `requireHod` (`createRequireRolesMiddleware(deps.db, deps.now, 'hod')`) strictly enforces that only an authenticated, active HOD may invoke `POST /api/complaints/:id/assign`.
2. **Strict Input Validation:** `assignComplaintSchema` (`.strict()`) accepts only `facultyId` (UUIDv4), ignoring any client-supplied role or department fields.
3. **Atomic Transactional Integrity & Department Scoping:** `assignComplaintService` executes inside `runInImmediateTransaction`:
   - Confirms complaint belongs to the HOD's department (`404 NOT_FOUND` otherwise).
   - Confirms target assignee exists in the same department, has `role === 'faculty'`, and is active.
   - Atomically updates `complaints`, inserts `complaint_status_history`, creates `notifications`, and logs `audit_events`.

## 4. Before vs. After Behaviour
| Scenario | Vulnerable Lab (`:4001`) | Secure Application (`:4000`) |
| :--- | :--- | :--- |
| Student attempts faculty assignment | `200 OK` — Mutates `status='assigned'` | `403 FORBIDDEN` — DB unchanged |
| Faculty attempts faculty assignment | `200 OK` — Mutates `status='assigned'` | `403 FORBIDDEN` — DB unchanged |
| Cross-department HOD attempts assignment | `200 OK` — Mutates `status='assigned'` | `404 NOT_FOUND` — DB unchanged |
| Invalid faculty ID | `404 NOT_FOUND` | `404 NOT_FOUND` — DB unchanged |
| Authorized same-dept HOD assigns faculty | `200 OK` — Assigned | `200 OK` — Assigned atomically & audited |

## 5. Verification & Evidence
- **Security Regression Test:** `REM-02` in `tests/security/remediation-regression.test.ts` (**PASS**)
- **Playwright E2E Verification:** `tests/e2e/security-remediation.spec.ts` (**PASS**)
- **Screenshots:**
  - Unauthorized assignment denied: [`rem-03-unauthorized-assignment-denied.png`](./screenshots/rem-03-unauthorized-assignment-denied.png)
  - Authorized HOD assignment working: [`rem-04-authorized-hod-assignment.png`](./screenshots/rem-04-authorized-hod-assignment.png)

## 6. Remaining Limitations
None. All state-changing administrative endpoints enforce server-side role middleware and atomic SQLite transactions.
