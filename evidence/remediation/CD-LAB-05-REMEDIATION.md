# Remediation Report: CD-LAB-05 — User Enumeration & Unthrottled Authentication

**Document Reference:** `CD-LAB-05-REMEDIATION`  
**Date:** 2026-11-30  
**Target Vulnerability:** `CD-LAB-05` (OWASP A07:2021 / CWE-204 & CWE-307)  
**Verified CVSS v3.1 (Lab Finding):** `5.3 (Medium)` — `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`  
**Status:** **REMEDIATED & VERIFIED IN SECURE APPLICATION** (Lab preserved intentionally vulnerable)

---

## 1. Original Vulnerability & Affected Endpoint
- **Vulnerable Lab Endpoint:** `POST /lab/api/auth/login` (`lab/vulnerable/routes/auth.ts`)
- **Secure Counterpart:** `POST /api/auth/login` (`apps/api/src/modules/auth/routes.ts` & `apps/api/src/middleware/rateLimit.ts`)

## 2. Original Root Cause
1. The lab login endpoint returned `"User not found"` for unknown emails and `"Wrong password"` for existing accounts, enabling reliable user enumeration.
2. The lab endpoint lacked any rate-limiting or throttling mechanism, permitting unlimited rapid login attempts.

## 3. Secure Implementation & Files Verified
- `apps/api/src/modules/auth/routes.ts` (`POST /auth/login`, `POST /auth/logout`)
- `apps/api/src/middleware/rateLimit.ts` (`LoginRateLimiter`)
- `apps/api/src/config/security.ts` (`LOGIN_RATE_LIMIT_WINDOW_MS = 60000`, `LOGIN_MAX_EMAIL_IP_FAILURES = 5`, `LOGIN_MAX_IP_ATTEMPTS = 20`, `buildSessionCookieOptions`)
- `apps/api/src/utils/password.ts` (`verifyPassword`, `verifyDummyPassword`)
- `tests/security/remediation-regression.test.ts` (`REM-05`)
- `tests/e2e/security-remediation.spec.ts`

### Description of the Fix
1. **Uniform Authentication Failure Response:** Unknown emails, incorrect passwords, and suspended accounts all return `HTTP 401` with `error.code = 'INVALID_CREDENTIALS'` and `error.message = 'Invalid email or password.'`.
2. **Async `scrypt` & Dummy Hash Execution:** When an account does not exist or is inactive, `verifyDummyPassword(password)` executes an async `scrypt` verification to avoid trivial early-return timing discrepancies.
3. **Composite Sliding-Window Rate Limiting:** `LoginRateLimiter` enforces `5` failed attempts per `(ip, email)` within a `60`-second window and `20` total attempts per IP within `60` seconds, returning `HTTP 429 RATE_LIMITED` with `Retry-After` without locking out legitimate users from other IPs.
4. **Secure Session & Cookie Hygiene:** Login rotates session tokens (`256`-bit opaque, SHA-256 hashed in SQLite), revokes prior session cookies, sets `HttpOnly; SameSite=Strict; Path=/` (plus `Secure` under TLS), and invalidates sessions on logout.

## 4. Before vs. After Behaviour
| Scenario | Vulnerable Lab (`:4001`) | Secure Application (`:4000`) |
| :--- | :--- | :--- |
| Nonexistent email login | `401` `"User not found"` | `401` `"Invalid email or password."` |
| Existing email wrong password | `401` `"Wrong password"` | `401` `"Invalid email or password."` |
| Suspended account login | N/A | `401` `"Invalid email or password."` |
| 6 rapid failed login attempts | `[401, 401, 401, 401, 401, 401]` | `[401, 401, 401, 401, 401, 429]` |
| Legitimate login after 60s window | `200 OK` | `200 OK` (`HttpOnly; SameSite=Strict`) |

## 5. Verification & Evidence
- **Security Regression Test:** `REM-05` in `tests/security/remediation-regression.test.ts` (**PASS**)
- **Playwright E2E Verification:** `tests/e2e/security-remediation.spec.ts` (**PASS**)
- **Screenshots:**
  - Generic authentication failure: [`rem-07-generic-auth-failure.png`](./screenshots/rem-07-generic-auth-failure.png)
  - Rate-limit response: [`rem-08-auth-rate-limit.png`](./screenshots/rem-08-auth-rate-limit.png)
  - Normal login & dashboard: [`rem-09-normal-login-dashboard.png`](./screenshots/rem-09-normal-login-dashboard.png)

## 6. Remaining Limitations
- Guaranteed constant-time authentication across all network, database, and JavaScript runtime layers cannot be mathematically guaranteed in Node.js; `verifyDummyPassword` mitigates gross early-return timing leaks, and `LoginRateLimiter` bounds online probing.
- Rate-limiter state is held in-memory per API process (appropriate for single-instance deployment; distributed deployments would require a shared store).
