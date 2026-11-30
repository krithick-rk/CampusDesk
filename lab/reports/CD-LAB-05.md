# Vulnerability Report: CD-LAB-05 — Authentication Abuse & User Enumeration

> **Vulnerability ID:** `CD-LAB-05`  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Target Environment:** CampusDesk Vulnerability Lab (`http://127.0.0.1:4001`)  
> **Affected Route:** `POST /lab/api/auth/login`  
> **Severity:** Medium  
> **CVSS v3.1 Vector:** `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:L` (Base Score: 6.5)  
> **OWASP Top 10:** A07:2021 — Identification and Authentication Failures  
> **CWE:** CWE-204: Observable Response Discrepancy & CWE-307: Improper Restriction of Excessive Authentication Attempts  

---

## 1. Description & Technical Analysis

User Enumeration occurs when an authentication endpoint returns distinct error messages or exhibits timing discrepancies based on whether a given username/email exists in the database. When combined with the absence of rate limiting (brute force abuse), attackers can harvest valid institutional email rosters and execute automated credential stuffing attacks without detection or throttling.

### Vulnerable Code Pattern (`lab/vulnerable/routes/auth.ts`)
```ts
const user = findUserByEmailStmt.get(email);
if (!user) {
  // VULNERABLE: Discloses that the email does not exist
  return res.status(401).json({ error: 'User not found' });
}

const isMatch = await verifyPassword(password, user.password_hash);
if (!isMatch) {
  // VULNERABLE: Confirms that the email exists, but password was incorrect
  return res.status(401).json({ error: 'Wrong password' });
}
```

---

## 2. Controlled Proof-of-Concept & Reproduction

### Prerequisites
- Lab server running on `http://127.0.0.1:4001`.
- Synthetic target: `student1@campus.edu` (valid) vs `unknown-account-99@campus.edu` (invalid).

### Reproduction Steps
1. Probe an invalid email:
   ```http
   POST /lab/api/auth/login HTTP/1.1
   Host: 127.0.0.1:4001
   Content-Type: application/json

   {"email":"unknown-account-99@campus.edu","password":"AnyPassword123!"}
   ```
   **Observed Response:** HTTP 401 `{"success":false,"error":"User not found"}`

2. Probe a valid synthetic email with an incorrect password:
   ```http
   POST /lab/api/auth/login HTTP/1.1
   Host: 127.0.0.1:4001
   Content-Type: application/json

   {"email":"student1@campus.edu","password":"WrongPassword123!"}
   ```
   **Observed Response:** HTTP 401 `{"success":false,"error":"Wrong password"}`

3. Send 6 rapid login requests in quick succession.
   **Observed Result:** All 6 requests are processed with HTTP 401; zero HTTP 429 `Too Many Requests` throttling responses are returned.

---

## 3. Security Impact

- **Account Harvesting:** Attackers can rapidly enumerate valid user emails and administrative accounts across institutional departments.
- **Credential Stuffing:** Lack of rate limiting enables high-velocity password guessing attacks against discovered accounts.

---

## 4. Remediation & Secure Architecture

In Secure Mode (`apps/api/src/modules/auth/routes.ts` & `apps/api/src/utils/password.ts`):
1. **Uniform Error Messages:** Returns identical HTTP 401 responses for both unknown emails and incorrect passwords:
   ```json
   {"success":false,"error":{"code":"INVALID_CREDENTIALS","message":"Invalid email or password."}}
   ```
2. **Timing Parity (Dummy Async Scrypt):** When an email is not found, the server computes a dummy async `scrypt` hash against a fixed internal salt to eliminate timing side-channels.
3. **Composite IP & Email Rate Limiting:** Enforces strict in-memory rate limiting throttling clients with HTTP 429 `RATE_LIMITED` after 5 failed attempts within a 15-minute window.

---

## 5. Evidence Reference

- Screenshot: [lab/evidence/screenshots/lab-06-auth-enum.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-06-auth-enum.png)
- Automated Test: `lab/tests/lab-vulnerabilities.test.ts` (Test Case: `LAB-05`)
