# Remediation Report: CD-LAB-04 — SQL Injection (SQLi)

**Document Reference:** `CD-LAB-04-REMEDIATION`  
**Date:** 2026-11-30  
**Target Vulnerability:** `CD-LAB-04` (OWASP A03:2021 / CWE-89)  
**Verified CVSS v3.1 (Lab Finding):** `5.3 (Medium)` — `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`  
**Status:** **REMEDIATED & VERIFIED IN SECURE APPLICATION** (Lab preserved intentionally vulnerable)

---

## 1. Original Vulnerability & Affected Endpoint
- **Vulnerable Lab Endpoint:** `GET /lab/api/complaints/search?q=...` (`lab/vulnerable/routes/complaints.ts`)
- **Secure Counterpart:** `GET /api/complaints?q=...` (`apps/api/src/modules/complaints/routes.ts` & `apps/api/src/db/complaintRepo.ts`)

## 2. Original Root Cause
The vulnerable laboratory search endpoint concatenated the raw query parameter `q` directly into a SQL string (`WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`), allowing boolean tautologies (`' OR '1'='1`) to alter query logic.

## 3. Secure Implementation & Files Verified
- `apps/api/src/db/complaintRepo.ts` (`listScopedComplaints`)
- `apps/api/src/utils/sql.ts` (`escapeLikePattern`)
- `packages/shared/src/schemas/complaint.ts` (`complaintListQuerySchema`)
- `tests/security/remediation-regression.test.ts` (`REM-04`)
- `tests/e2e/security-remediation.spec.ts`

### Description of the Fix
1. **Parameterized Prepared Statements:** All database queries across `apps/api/src/db/*.ts` use `better-sqlite3` bound `?` placeholders (`c.subject LIKE ? ESCAPE '\\' OR c.ticket_ref LIKE ? ESCAPE '\\'`). Zero user-controlled string interpolation into SQL exists.
2. **LIKE Metacharacter Escaping:** `escapeLikePattern` escapes `\`, `%`, and `_` before binding, preventing wildcard abuse.
3. **Static Identifier Mapping & Scoping:** `sortBy` and `sortOrder` are validated against strict Zod enums and mapped via static SQL `CASE WHEN ? = ...` branches. Search requires authentication and remains strictly scoped to the caller's role/department.

## 4. Before vs. After Behaviour
| Scenario | Vulnerable Lab (`:4001`) | Secure Application (`:4000`) |
| :--- | :--- | :--- |
| Unauthenticated search | `200 OK` — Publicly accessible | `401 UNAUTHORIZED` — Rejected |
| Boolean tautology (`NoSuchKeyword12345' OR '1'='1`) | `200 OK` — Returns 4 unrelated complaints | `200 OK` — Returns 0 complaints (literal match) |
| Wildcard probe (`%`) | Matches all rows | Returns 0 complaints (escaped `\%`) |
| Ordinary search (`Workstation`) | Returns matching rows | Returns matching scoped rows |

## 5. Verification & Evidence
- **Security Regression Test:** `REM-04` in `tests/security/remediation-regression.test.ts` (**PASS**)
- **Playwright E2E Verification:** `tests/e2e/security-remediation.spec.ts` (**PASS**)
- **Screenshot:** [`rem-06-sqli-literal-search.png`](./screenshots/rem-06-sqli-literal-search.png)

## 6. Remaining Limitations
None. Repository-wide scan of `apps/api/src/db/` confirmed zero SQL string interpolations.
