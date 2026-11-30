# VAPT Assessment Report: CD-LAB-05 — User Enumeration & Unthrottled Authentication

**Document Reference:** `CD-LAB-05-VAPT`  
**Assessment Date:** 2026-11-30  
**Assessor:** DevSecOps Coordinator / VAPT Analyst  
**Target Host:** `http://127.0.0.1:4001` (Lab) vs `http://127.0.0.1:4000` (Secure API)  
**Status:** **CONFIRMED VULNERABLE IN LAB; FULLY MITIGATED IN SECURE PRODUCTION**  

---

## 1. Executive Summary

During the Phase 4 assessment, the authentication endpoint `POST /lab/api/auth/login` was evaluated for user enumeration and rate-limiting vulnerabilities. Two distinct security weaknesses were confirmed:
1. **Differentiated Error Messages (User Enumeration):** The endpoint returns `"User not found"` when probed with a non-existent email address, but returns `"Wrong password"` when probed with an existing email address and an invalid password. An unauthenticated attacker can determine with 100% certainty whether an arbitrary email address belongs to a registered university user.
2. **Missing Rate Limiting (Brute-Force / Credential Stuffing Risk):** When subjected to a bounded sequence of 6 rapid consecutive failed login attempts, the lab endpoint processed every request and returned `HTTP 401 Unauthorized` without throttling, delay, or an `HTTP 429 Too Many Requests` response.

In the secure CampusDesk implementation (`POST /api/auth/login`):
1. The server returns a uniform error message (`"Invalid email or password."`) regardless of whether the email exists. To prevent timing side-channel leaks, the server executes a dummy async `scrypt` hash calculation when non-existent accounts are probed.
2. The endpoint is protected by an in-memory sliding-window rate limiter that triggers after 5 failed login attempts per IP within 15 minutes, returning `HTTP 429 Too Many Requests`.

---

## 2. Technical Vulnerability Details

| Attribute | Specification |
| :--- | :--- |
| **Vulnerability Identifier** | `CD-LAB-05` |
| **CWE Classification** | [CWE-204: Observable Response Discrepancy](https://cwe.mitre.org/data/definitions/204.html) & [CWE-307: Improper Restriction of Excessive Authentication Attempts](https://cwe.mitre.org/data/definitions/307.html) |
| **OWASP Classification** | [OWASP Top 10:2021 A07 — Identification and Authentication Failures](https://owasp.org/Top10/A07_2021-Identification_and_Authentication_Failures/) |
| **Vulnerable Route** | `POST /lab/api/auth/login` in `lab/vulnerable/routes/auth.ts` |
| **Secure Counterpart** | `POST /api/auth/login` in `apps/api/src/routes/auth.ts` |
| **Authentication Required** | **None** (Public Login Endpoint) |
| **Non-Existent User Response** | `HTTP 401` with `{"error": "User not found"}` |
| **Existing User Wrong Password** | `HTTP 401` with `{"error": "Wrong password"}` |
| **Rate Limiter on Lab** | **None** (Statuses: `[401, 401, 401, 401, 401, 401]`) |
| **Rate Limiter on Secure** | **Active** (Returns `HTTP 429` on 5th/6th attempt) |

---

## 3. CVSS Severity Rating & Metric Rationales

### CVSS v3.1 Assessment (Verified)

- **Base Score:** **5.3** (Medium) — *Verified via FIRST.org CVSS v3.1 specification (`ISS = 0.2200`, `Impact = 1.4124`, `Exploitability = 3.8870`, `Roundup(1.4124 + 3.8870) = 5.3`)*
- **Vector String:** `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N`

#### Metric Justifications
- **Attack Vector (AV: Network - N):** Accessible over HTTP/network without prior access.
- **Attack Complexity (AC: Low - L):** Trivial credential probing requiring no specialized tools or timing.
- **Privileges Required (PR: None - N):** Unauthenticated public endpoint.
- **User Interaction (UI: None - N):** Executes without victim interaction.
- **Scope (S: Unchanged - U):** Confined to authentication and directory enumeration.
- **Confidentiality Impact (C: Low - L):** Leaks user existence and identity confirmation across the student, faculty, and administrative population.
- **Integrity Impact (I: None - N):** Does not directly compromise data integrity or bypass password verification.
- **Availability Impact (A: None - N):** The demonstrated 6-request probe does not deny service.

*(Note: CVSS v4.0 provisional score removed during Phase 5 review; CVSS v3.1 is the authoritative verified rating.)*

---

## 4. Controlled Proof-of-Concept & Reproduction Steps

### Test 1: Probe Non-Existent User
```http
POST /lab/api/auth/login HTTP/1.1
Host: 127.0.0.1:4001
Content-Type: application/json

{
  "email": "nonexistent.user.999@campus.edu",
  "password": "AnyPassword123!"
}
```

**Observed Response:**
```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json; charset=utf-8

{
  "success": false,
  "vulnerability": "CD-LAB-05: User Enumeration - Error differentiates user existence",
  "error": "User not found"
}
```

### Test 2: Probe Existing User with Invalid Password
```http
POST /lab/api/auth/login HTTP/1.1
Host: 127.0.0.1:4001
Content-Type: application/json

{
  "email": "student1@campus.edu",
  "password": "WrongPassword123!"
}
```

**Observed Response:**
```http
HTTP/1.1 401 Unauthorized
Content-Type: application/json; charset=utf-8

{
  "success": false,
  "vulnerability": "CD-LAB-05: User Enumeration - Error differentiates user existence",
  "error": "Wrong password"
}
```
**Observation:** Comparing Test 1 and Test 2 proves that an adversary can harvest valid university emails.

### Test 3: Bounded 6-Request Rapid Login Probe
Executing 6 rapid consecutive login attempts to `POST /lab/api/auth/login`:
```
Attempt 1 -> HTTP 401 (Wrong password)
Attempt 2 -> HTTP 401 (Wrong password)
Attempt 3 -> HTTP 401 (Wrong password)
Attempt 4 -> HTTP 401 (Wrong password)
Attempt 5 -> HTTP 401 (Wrong password)
Attempt 6 -> HTTP 401 (Wrong password)
```
**Observation:** All 6 requests were processed immediately. Zero rate limiting or `HTTP 429` status codes were returned.

---

## 5. Secure Counterpart Verification

The identical probes were evaluated against the secure API (`http://127.0.0.1:4000`):

### 1. Uniform Error Message
- Non-existent user probe: `HTTP 401` -> `{"success": false, "error": "Invalid email or password."}`
- Existing user bad password probe: `HTTP 401` -> `{"success": false, "error": "Invalid email or password."}`

### 2. Side-Channel Timing Defense
In `apps/api/src/routes/auth.ts`:
```typescript
if (!user) {
  // Execute dummy scrypt verification so response latency matches genuine hash verification
  await dummyScryptVerify();
  return res.status(401).json({ success: false, error: 'Invalid email or password.' });
}
```

### 3. Rate Limiting Defense
Executing the same 6 rapid failed attempts against `POST /api/auth/login`:
```
Attempt 1 -> HTTP 401
Attempt 2 -> HTTP 401
Attempt 3 -> HTTP 401
Attempt 4 -> HTTP 401
Attempt 5 -> HTTP 401
Attempt 6 -> HTTP 429 Too Many Requests (Rate limit threshold engaged)
```

---

## 6. Evidence References
- **Raw HTTP Traffic:** [`lab/evidence/vapt/CD-LAB-05/raw-traffic.json`](../evidence/vapt/CD-LAB-05/raw-traffic.json)
- **Detailed Evidence Dossier:** [`lab/evidence/vapt/CD-LAB-05/evidence.md`](../evidence/vapt/CD-LAB-05/evidence.md)
- **Screenshot:** [`lab/evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png`](../evidence/vapt/screenshots/vapt-05-auth-user-enum-comparison.png)
- **Automated Test ID:** `VAPT-05-LAB-ENUM`, `VAPT-05-LAB-RATE`, `VAPT-05-SEC-ENUM`, `VAPT-05-SEC-RATE` in `lab/reports/VAPT_EXECUTION_REGISTER.md`

---

## 7. Recommended Remediation (For Phase 5)
1. **Uniform Authentication Error Responses:** Standardize all authentication failure messages to `"Invalid email or password."`.
2. **Side-Channel Timing Protection:** Always perform an identical computation workload (dummy password hash verification) when an account does not exist.
3. **Multi-Tier Rate Limiting:** Enforce IP-based rate limiting on login routes (e.g., maximum 5 attempts per 15-minute window) and progressive account lockout backoffs.
