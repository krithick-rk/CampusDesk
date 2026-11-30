# CampusDesk — Security Architecture & Engineering Design

**Document Version:** 1.1  
**Security Baseline:** OWASP ASVS 5.0.0 (L1/L2 Controls) & OWASP Top 10:2025  
**Core Motto:** Server-authoritative controls, defense-in-depth, least privilege, zero trust in client state.

---

## 1. Authentication & Password Protection

### 1.1 Password Hashing Architecture
- **Algorithm:** Asynchronous salted `scrypt` using Node.js standard cryptographic runtime (`promisify(crypto.scrypt)` — `scryptSync` is prohibited so the Express event loop is never blocked).
- **Cryptographic Parameters:**
  - Salt: 16 bytes (128 bits) cryptographically random salt per user generated via `crypto.randomBytes(16)`.
  - Cost factor ($N$): $16384$ ($2^{14}$), block size ($r$): $8$, parallelization ($p$): $1$, key length: $64$ bytes, explicit `maxmem: 64 * 1024 * 1024` (64 MiB).
  - Concurrency control: Password hashing/verification passes through a bounded concurrency semaphore to prevent libuv thread-pool starvation under concurrent login attempts.
- **Storage Format:** Versioned string `scrypt$v=1$N=16384,r=8,p=1$<hex_salt>$<hex_derived_key>`.
- **Verification Routine:**
  - Password verification validates equal buffer lengths before calling `crypto.timingSafeEqual` to eliminate timing side-channels and `RangeError` exceptions.
  - Plaintext passwords are never logged, persisted, or cached.

### 1.2 User Enumeration & Timing Attack Defense
- **Generic Error Envelope:** Failed authentication returns an identical `401 Unauthorized` response across wrong password, unknown email, and suspended account (`is_active = 0`):
  ```json
  {
    "success": false,
    "error": { "code": "INVALID_CREDENTIALS", "message": "Invalid email or password." },
    "meta": { "requestId": "...", "timestamp": "..." }
  }
  ```
- **Universal Dummy Hash Execution:** On **every** authentication failure path—including (a) unknown email, (b) suspended account (`is_active = 0`), and (c) internally flagged/locked accounts—the server executes async `crypto.scrypt` with identical parameters (`N=16384, r=8, p=1, keylen=64, maxmem=64*1024*1024`) against a startup-generated non-secret dummy salt and hash, followed by buffer-length-checked `crypto.timingSafeEqual`.
- **Composite Rate Limiting (Zero Enumeration Oracle):**
  - Instead of returning `429` based solely on an existing database account (which creates an enumeration oracle), login throttling keys on **composite `(ip, normalized_email)`** (max **5 failures per 60 seconds**) plus a **per-IP ceiling** (max **20 attempts per 60 seconds**).
  - Exceeding either threshold returns a uniform `429 Too Many Requests` (`RATE_LIMITED`, with `Retry-After` header) regardless of whether `normalized_email` exists in `users`.
  - Internal `users.failed_login_attempts` / `lockout_until` columns record telemetry without altering external `401` vs `429` parity.
- **Statistical Timing Verification (`AUTH-03`):** Tested via unit test asserting the dummy `scrypt` branch runs on missing/disabled accounts plus `N >= 30` interleaved API samples comparing median/p95 latency deltas within bounded localhost tolerance (documenting residual SQLite write jitter on local Windows x64).

---

## 2. Server-Side Session Management

### 2.1 Token Generation, Hashed Storage & Lifecycle
```mermaid
flowchart LR
    Crypto["crypto.randomBytes(32)\n(256-bit cryptographically secure random)"]
    Token["Raw Opaque Bearer Token (64-char hex)"]
    Hash["crypto.createHash('sha256').update(token).digest('hex')"]
    Cookie["Client Cookie (campusdesk_session)\nHttpOnly; SameSite=Strict; Path=/"]
    DB[("sessions Table\n(token_hash, csrf_secret, user_id, timestamps)")]

    Crypto --> Token
    Token --> Cookie
    Token --> Hash
    Hash --> DB
```
- **Bearer Token Entropy:** Generated using `crypto.randomBytes(32)` providing 256 bits of entropy; stored only as its SHA-256 hash (`sessions.token_hash`).
- **Session Rotation & Replacement:**
  1. Successful login (`POST /api/auth/login`) issues a fresh session token and **revokes any pre-existing `campusdesk_session` cookie** sent with the login request.
  2. Privilege, role, department, status, or password modifications via `PATCH /api/admin/users/:id` atomically revoke **all** active sessions (`WHERE user_id = ? AND revoked_at IS NULL`) inside the same `BEGIN IMMEDIATE` transaction.
- **Explicit Logout (`POST /api/auth/logout`):** Does not rotate tokens—instead sets `revoked_at = CURRENT_TIMESTAMP` and clears the cookie with identical flags (`Set-Cookie: campusdesk_session=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/` + `; Secure` on `:4443`).

### 2.2 Session Lookup, Timeouts & Contention Control
- Session middleware queries `sessions JOIN users` enforcing `s.token_hash = ? AND s.revoked_at IS NULL AND u.is_active = 1`.
- **Idle Timeout:** 30 minutes (`now - last_seen_at <= 30m`); DB updates to `last_seen_at` are throttled to `>= 60s` intervals to prevent SQLite write-lock contention during parallel SPA requests.
- **Absolute Timeout:** Hard cutoff at 8 hours (`now < expires_at`).

### 2.3 Cookie Hardening
- `HttpOnly: true`, `SameSite: Strict`, `Path: /`, `Secure: true` (when running on the `:4443` TLS profile).
- Lab Mode uses a strictly separate cookie name (`campusdesk_lab_session`) and secret (`CAMPUSDESK_LAB_SECRET`) so host-scoped `127.0.0.1` cookies never clobber Secure Mode sessions.

---

## 3. Cross-Site Request Forgery (CSRF) Defense

CampusDesk implements the **Synchronizer Token Pattern** backed by per-session cryptographic verification and exact `ALLOWED_ORIGINS` enforcement:

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser SPA
    participant Server as Express API
    participant Session as SQLite sessions (csrf_secret)

    Note over Client,Server: Step 1: Bootstrap Session & Token (Cache-Control: no-store)
    Client->>Server: POST /api/auth/login (or GET /api/auth/csrf with cookie)
    Server->>Session: Generate 256-bit csrf_secret bound to session.id
    Server-->>Client: Returns csrfToken = HMAC-SHA256(csrf_secret, session.id)

    Note over Client,Server: Step 2: Authenticated State-Changing Request
    Client->>Server: POST /api/complaints
    Note over Client: Cookie: campusdesk_session=...\nX-CSRF-Token: <csrfToken>
    Server->>Server: 1. Parse Origin (or new URL(referer).origin) -> exact ALLOWED_ORIGINS match
    Server->>Server: 2. Recompute HMAC-SHA256(session.csrf_secret, session.id) & compare via timingSafeEqual
    alt Valid Token & Origin
        Server-->>Client: 201 Created
    else Missing/Invalid Token or Origin Mismatch
        Server-->>Client: 403 Forbidden (CSRF_VALIDATION_FAILED)
    end
```

- **Per-Session `csrf_secret` Storage:** `sessions.csrf_secret` stores a 256-bit random hex secret created at login. `GET /api/auth/csrf` and `GET /api/auth/session` return `HMAC-SHA256(csrf_secret, session.id)` with `Cache-Control: no-store`, remaining stable across concurrent browser tabs and rotating only on login/session rotation.
- **Exact `ALLOWED_ORIGINS` Profile Matching:** Hostname-only checking is prohibited. When `Origin` is present (or falling back to `new URL(referer).origin` if `Origin` is absent), the parsed origin must exactly match the active profile's `ALLOWED_ORIGINS` (`scheme://host:port`):
  - Dev Vite Proxy: `['http://127.0.0.1:5173', 'http://127.0.0.1:4000']`
  - Single-Origin HTTP: `['http://127.0.0.1:4000']`
  - Local HTTPS Demo: `['https://127.0.0.1:4443']`
  - Lab Mode: `['http://127.0.0.1:4001', 'http://127.0.0.1:5173']` (or `['http://127.0.0.1:4001']` standalone)
  - Malformed URLs or mismatches fail closed with `403 CSRF_VALIDATION_FAILED`.
- **`POST /api/auth/login` Exemption & Compensating Controls:** `POST /api/auth/login` is exempt from `X-CSRF-Token` (no pre-login session exists) and is protected by three compensating controls: (1) exact `ALLOWED_ORIGINS` validation when `Origin`/`Referer` is present, (2) strict `Content-Type: application/json` enforcement (blocking form/text simple requests), and (3) strict CORS denial.

---

## 4. Centralized Authorization & Data Isolation (BOLA / BFLA Prevention)

1. **Deterministic Check Order:** Tier-1 RBAC (`403 FORBIDDEN` / `403 SUPPORT_ACCESS_REQUIRED`) runs *before* Tier-2 SQL object scoping (`404 NOT_FOUND`), followed by Tier-3 state/business checks (`400 INVALID_STATE_TRANSITION`).
2. **Object-Level Scoping in SQL:** Data access queries enforce ownership and department boundaries directly inside parameterized SQL statements:
   ```typescript
   const stmt = db.prepare(`
     SELECT * FROM complaints
     WHERE id = ? AND created_by = ?
   `);
   const complaint = stmt.get(complaintId, req.user.id);
   if (!complaint) {
     return res.status(404).json({
       success: false,
       error: { code: 'NOT_FOUND', message: 'Resource not found.' },
       meta: { requestId: req.requestId, timestamp: new Date().toISOString() }
     });
   }
   ```
3. **Internal Staff Note Isolation:** When `req.user.role === 'student'`, `GET /api/complaints/:id` queries `complaint_comments` with `AND visibility = 'student_visible'`. Student `POST` with `visibility: 'internal_staff'` returns `403 FORBIDDEN`. `internal_staff` notes never trigger Student notifications.
4. **Administrator Support-Access Gate:** Routine `GET /api/complaints*` returns `403 SUPPORT_ACCESS_REQUIRED` for `admin`. Exceptional support reads use `/api/admin/support/complaints*` requiring `support_access_enabled === 1` + Zod-validated `reason` (10–250 chars) + fail-closed `audit_events` commit.

---

## 5. Input Validation & Injection Prevention

1. **Strict Zod `.strict()` Mode Only:** Every mutation schema uses `.strict()` / `z.strictObject()` to **reject** unknown properties with `400 VALIDATION_ERROR` (`.strip()` is strictly prohibited). Path `:id` parameters validate `z.string().uuid()` (`400 INVALID_UUID`). JSON body size is capped at `100 KB` (`413 PAYLOAD_TOO_LARGE`).
2. **SQL Injection Elimination:**
   - 100% of queries in `apps/` and `database/` use `better-sqlite3` prepared statements (`?` placeholders).
   - `?q=` search on `GET /api/complaints` escapes SQLite `LIKE` wildcards (`%`, `_`, `\`) using `LIKE ? ESCAPE '\'`.
   - Dynamic sorting (`sortBy`, `sortOrder`) maps strictly against a hardcoded column allowlist.

---

## 6. Cross-Site Scripting (XSS) & Content Security Policy

1. **Contextual Encoding:** React 19 renders all user-supplied content as text nodes (`{complaint.description}`).
2. **Ban on Dangerous Sinks:** `dangerouslySetInnerHTML`, `innerHTML`, `document.write`, and `eval()` are banned across `apps/` and `packages/` and enforced by local `.semgrep/` rules.
3. **Content Security Policy (CSP):**
   ```http
   Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self';
   ```

---

## 7. Security Headers & Transport Security

Configured centrally via `helmet` (`^8.1.0`):

| Header | Configured Value | Profile Scope | Purpose |
| :--- | :--- | :--- | :--- |
| `Content-Security-Policy` | Restrictive `'self'` / `'none'` directive | All modes | Blocks inline scripts, unauthorized CDNs, and XSS execution. |
| `X-Content-Type-Options` | `nosniff` | All modes | Prevents MIME-type sniffing. |
| `X-Frame-Options` | `DENY` | All modes | Prevents clickjacking / framing. |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | All modes | Limits referrer leakage. |
| `Cross-Origin-Opener-Policy` | `same-origin` | All modes | Isolates browsing context. |
| `Cross-Origin-Resource-Policy` | `same-origin` | All modes | Restricts cross-origin resource reads. |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` (`hsts: false` in HTTP dev) | **HTTPS `:4443` ONLY** | Verified strictly in ephemeral Playwright/incognito contexts so host-scoped `127.0.0.1` HSTS never locks out HTTP `:5173`/`:4000` dev servers. |

---

## 8. Audit Logging & Error Handling

1. **Redaction & Unknown-Email Protection:** Audit logs and local error logs strictly redact passwords, hashes, session tokens, CSRF tokens, and full complaint narrative bodies. On `AUTH_LOGIN_FAILED` with an unknown email, `audit_events.metadata_minimized` stores a pseudonymized SHA-256 prefix (`emailSha256Prefix`)—never raw untrusted input strings (preventing accidental password-in-email-field leakage).
2. **Complete `audit_events` Action Catalogue:**
   - Auth: `AUTH_LOGIN_SUCCESS`, `AUTH_LOGIN_FAILED`, `AUTH_LOGOUT`
   - Complaints: `COMPLAINT_CREATED`, `COMPLAINT_TRIAGED`, `COMPLAINT_METADATA_UPDATED`, `COMPLAINT_ASSIGNED`, `COMPLAINT_REASSIGNED`, `COMPLAINT_STATUS_CHANGED`, `COMPLAINT_COMMENT_ADDED`
   - Admin & Directory: `USER_CREATED`, `USER_UPDATED`, `USER_SUSPENDED`, `ROLE_MODIFIED`, `USER_PASSWORD_RESET`, `DEPARTMENT_CREATED`, `DEPARTMENT_UPDATED`, `CATEGORY_CREATED`, `CATEGORY_UPDATED`
   - Support Access & Security Denials: `ADMIN_SUPPORT_COMPLAINT_LISTED`, `ADMIN_SUPPORT_COMPLAINT_VIEWED`, `ADMIN_SUPPORT_ACCESS_DENIED`, `CSRF_VALIDATION_FAILED`, `RATE_LIMIT_TRIGGERED`, `UNAUTHORIZED_ACCESS_DENIED`
3. **Failure Semantics (Fail-Closed vs. Fail-Safe Denial):**
   - **Domain mutations & Admin support reads:** Execute inside the same SQLite `BEGIN IMMEDIATE` transaction as `audit_events` insertion; if audit logging fails, the transaction rolls back and returns `500 INTERNAL_ERROR` (fail closed).
   - **Security denials (`401`/`403`/`404`/`429`):** Always return the HTTP denial response to the client even if the audit DB insert fails (fail-safe denial), logging a critical diagnostic error locally with `requestId`.
