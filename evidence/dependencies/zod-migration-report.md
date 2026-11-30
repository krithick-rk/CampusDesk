# CampusDesk — Zod 4 Security Migration & Architectural Review Report

> **Project:** CampusDesk: Secure University Student Services and Grievance Management System  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Phase:** 2.6 Zod 4 Security Migration and Full Regression Verification  
> **Target Package:** `zod@4.6.7` (Upgraded from `zod@3.24.2` / `3.25.76`)  
> **Date:** November 30, 2026  

---

## 1. Background & Migration Objectives

In Phase 2.5, a production dependency audit identified advisory `GHSA-mrhx-c7xc-m3w5` (CVE-2025-24966) in `zod < 4.6.6` (High severity, CWE-770), causing `npm audit --omit=dev` to exit with code 1.

The objective of Phase 2.6 was to:
1. Migrate CampusDesk across all workspace manifests from Zod 3 to the official patched release `zod@4.6.7`.
2. Ensure zero Zod 3 transitive or duplicate packages remain in the production dependency tree.
3. Reconcile all schema parsing, error extraction, and type inference contracts across `@campusdesk/shared`, `@campusdesk/api`, and `@campusdesk/web`.
4. Execute full regression testing across unit, API, E2E, and evidence capture suites.
5. Achieve an `npm audit --omit=dev` exit code of 0 without using `npm audit fix --force` or audit suppressions.

---

## 2. Dependency Tree Analysis & Manifest Changes

### Package Manifest Updates
1. **`apps/api/package.json`**:
   - Updated `"zod": "^3.24.0"` -> `"zod": "4.6.7"`
2. **`packages/shared/package.json`**:
   - Updated `"zod": "^3.24.0"` -> `"zod": "4.6.7"`
3. **`apps/web/package.json`**:
   - Consumes `@campusdesk/shared` (inherits canonical Zod 4 types).
4. **`package.json` (Root)**:
   - Synchronized workspace references via `npm install`.

### Final Dependency Tree Verification
```
$ npm ls zod --all
campusdesk@1.0.0 D:\University\8 sem\web application security\CIA\WebApp
+-- @campusdesk/api@1.0.0 -> .\apps\api
| `-- zod@4.6.7
`-- @campusdesk/shared@1.0.0 -> .\packages\shared
  `-- zod@4.6.7 deduped
```
- Exactly one unified version of Zod is installed: `4.6.7`.
- No lingering Zod 3 installations or nested sub-dependencies exist.

---

## 3. Zod 3 to 4 Compatibility & Breaking Changes Addressed

During the migration, the complete schema surface was audited against Zod 4 specifications:

### 1. `ZodIssue.path` Type Expansion (`PropertyKey[]`)
- **Breaking Change in Zod 4:** In Zod 3, `issue.path` was typed as `(string | number)[]`. In Zod 4, the path array type was broadened to `PropertyKey[]` (which includes `symbol`).
- **Location Affected:** `apps/web/src/components/common/formatters.ts` in `extractZodFieldErrors()`.
- **Reconciliation:**
  ```ts
  export function extractZodFieldErrors(
    issues: ReadonlyArray<{ path?: ReadonlyArray<PropertyKey> | readonly (string | number)[]; message: string }>,
  ): Record<string, string> {
    const fieldErrors: Record<string, string> = {};
    for (const issue of issues) {
      const rawFirst = issue.path && issue.path.length > 0 ? issue.path[0] : undefined;
      const key = rawFirst !== undefined ? String(rawFirst) : '_form';
      if (!fieldErrors[key]) {
        fieldErrors[key] = issue.message;
      }
    }
    return fieldErrors;
  }
  ```
  This cleanly handles any `PropertyKey`, converts keys safely via `String()`, and ensures seamless UI error display across all React forms (`LoginPage`, `SubmitComplaintPage`, `CommentForm`, `HodTriagePanel`, `HodAssignPanel`, `StatusTransitionPanel`).

### 2. Strict Object Schemas (`z.strictObject`)
- All mutation schemas utilize `z.strictObject()`, which in Zod 4 rigorously rejects unknown fields with `unrecognized_keys` issue codes.
- Verified in `INPUT-01` and `ZOD4-MIG-01` that injecting extraneous payload fields returns HTTP 400 `VALIDATION_ERROR`.

### 3. Cross-Field Invariant Enforcement (`superRefine`)
- Custom cross-field validation rules in `createUserSchema` and `updateUserSchema` (e.g., verifying admin accounts have `departmentId: null` while student/faculty require valid UUIDs) use `ctx.addIssue({ code: z.ZodIssueCode.custom, ... })`.
- Verified in `ZOD4-MIG-06` that `superRefine` executes deterministically under Zod 4.

### 4. Query Parameter Parsing & Coercion (`positiveIntQueryParamSchema`, `booleanQueryParamSchema`)
- Zod 4 correctly processes pipeline schemas (`z.union([...]).pipe(targetSchema).default(defaultValue)`).
- Verified in `ZOD4-MIG-02` that array injections (`?page[]=1`), booleans, negative integers, and floats are safely rejected.

---

## 4. Architectural Security Layering

CampusDesk enforces a two-tier defense model against input exhaustion and ReDoS attacks:

1. **Layer 1: Pre-Parsing Request Ceiling (`bodyAndContentType.ts`)**
   - Enforces `MAX_BODY_BYTES = 100 * 1024` (100 KB).
   - Requests exceeding 100 KB are dropped immediately with HTTP 413 `PAYLOAD_TOO_LARGE` before any JSON parsing or Zod schema execution.
2. **Layer 2: Engine-Level Collection Safety (`zod@4.6.7`)**
   - The patched Zod 4 engine neutralizes memory exhaustion and unbounded recursion on collection parsers.
   - Dual protection guarantees that neither oversized payloads nor maliciously structured inputs can impact server availability.
