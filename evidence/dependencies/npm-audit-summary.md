# CampusDesk — Production Dependency Security Audit & Triage Report

**Date:** 2026-11-30  
**Target:** Production Dependencies (`npm audit --omit=dev`)  
**Monorepo Packages:** `@campusdesk/shared`, `@campusdesk/api`, `@campusdesk/web`  
**Tool Version:** Node.js v24.14.1 / npm 11.x  

---

## 1. Executive Audit Summary

A deterministic security audit was executed against all production dependencies across the workspace using:
```bash
npm audit --omit=dev --json
```

- **Total Production Dependencies Audited:** 79
- **Total Vulnerabilities Identified:** 1
- **Severity Breakdown:**
  - Critical: 0
  - High: 1
  - Moderate: 0
  - Low: 0
- **Automated Fix Policy:** As instructed, `npm audit fix --force` was **NOT** executed. Dependencies were not silently upgraded.

---

## 2. Vulnerability Detail & Technical Triage

### GHSA-mrhx-c7xc-m3w5: Zod Memory Exhaustion on Oversized Collections

| Metric | Detail |
| :--- | :--- |
| **Package Name** | `zod` |
| **Advisory URL** | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| **Common Weakness Enumeration** | CWE-770: Allocation of Resources Without Limits or Throttling |
| **CVSS v3.1 Vector** | `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:N/I:N/A:H` |
| **CVSS v3.1 Base Score** | **7.5 (High)** |
| **Affected Version Range** | `<4.6.6` |
| **Installed Version** | `3.24.2` |
| **Dependency Classification** | **Direct Dependency** (`packages/shared`, `apps/api`) |
| **Available Fix** | `zod@4.6.7` (`isSemVerMajor: true`) |

### Vulnerability Mechanism
In affected versions of Zod (`<4.6.6`), recursive or unbounded validation of deeply nested, constrained collections (such as arrays of objects with regex and min/max assertions) can consume excessive heap memory during iterative issue generation when fed multi-megabyte payloads, potentially leading to Node.js V8 heap out-of-memory crashes (`ERR_WORKER_OUT_OF_MEMORY` or `JavaScript heap out of memory`).

---

## 3. Breaking Change & Upgrade Risk Analysis

The upstream maintainers only patched this vulnerability within the **Zod v4** major release line (`>=4.6.6`). No patch backport exists for Zod v3 (`3.24.x`).

Upgrading from `zod@^3.24.0` to `zod@4.6.7` presents the following critical breaking-change risks:
1. **Schema API Refactoring:** Zod v4 alters internal schema representations and issue shape structures (`ZodIssue`, `ZodError.issues`), which would break `@campusdesk/shared` schema parsers and error extraction formatters (`extractZodFieldErrors`).
2. **Refinement Behavior:** Changes to `.superRefine()` and `.refine()` execution semantics across object schemas.
3. **Strict Validation Pipeline:** Incompatibilities with `.strictObject()` and type inference helpers (`z.infer<T>`).
4. **Instability Risk:** Forcing `zod@4.6.7` would require refactoring all validation schemas across all three monorepo packages, introducing significant regression risks into an already verified and deterministic codebase.

---

## 4. Architectural Defense-in-Depth Mitigation

In CampusDesk, this vulnerability is **fully mitigated at Layer 1 (Network / Gateway Ingestion)** by existing server-authoritative security controls:

### 1. Hard 100 KB Request Body Ceiling (`bodyAndContentTypeMiddleware`)
Before any request body reaches JSON deserialization or Zod schema validation, `apps/api/src/middleware/bodyAndContentType.ts` enforces a strict byte counter:
```typescript
const MAX_BODY_BYTES = 100 * 1024; // 100 KB limit
```
Any request body exceeding 100 KB is immediately aborted with `413 PAYLOAD_TOO_LARGE` at the raw TCP stream level. An attacker cannot deliver the multi-megabyte collections required to trigger V8 heap exhaustion.

### 2. Strict Collection Limits in Shared Schemas
All collection fields in `packages/shared/src/schemas/` define explicit upper bounds:
- Query limits: bounded by `positiveIntQueryParamSchema` with maximum 100 items.
- Search queries: bounded to `max(100)` characters.
- Free-form text fields (complaint description, comments, reasons): bounded to `max(4000)` and `max(2000)` characters.

### 3. Rate Limiting Protection
Rate limiting middleware (`apps/api/src/middleware/rateLimit.ts`) restricts mutation request frequency, preventing sustained high-volume collection probing.

---

## 5. Audit Recommendation

| Action | Decision | Justification |
| :--- | :---: | :--- |
| **Run `npm audit fix --force`** | **REJECTED** | Would install `zod@4.6.7` (major breaking changes), breaking the contract pipeline and UI forms. |
| **Apply Architectural Mitigation** | **ACCEPTED & ACTIVE** | 100 KB gateway limit (`413 PAYLOAD_TOO_LARGE`) completely neutralizes the attack vector. |
| **Future Planned Migration** | **PLANNED FOR POST-CIA 3** | Plan migration to Zod v4 in a dedicated major version cycle with complete regression testing. |
