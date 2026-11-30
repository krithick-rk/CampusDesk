# CampusDesk — Vulnerability Laboratory Safety & Containment Policy

**Document Version:** 1.1  
**Target Environment:** Local Educational Testing Lab Only (`127.0.0.1:4001`)  
**Primary Principle:** Absolute containment, zero production exposure, strictly non-destructive proofs.

---

## 1. Laboratory Purpose & Educational Scope

CampusDesk includes an opt-in, deliberately vulnerable laboratory configuration (`npm run dev:lab`) created solely for academic evaluation under the Web Application Security curriculum. The lab enables reproducible demonstration of five classic OWASP vulnerabilities (`CD-LAB-01`..`CD-LAB-05`) on synthetic data, followed by empirical verification of their remediation in Secure Mode (`127.0.0.1:4000`).

---

## 2. Non-Negotiable Safety Invariants

The laboratory environment is governed by mandatory architectural and operational gates:

```mermaid
flowchart TD
    Start["Server Bootstrap Request"] --> CheckHost{"Is HOST === '127.0.0.1'?"}
    CheckHost -- No --> AbortHost["ABORT: Refuse non-loopback or 'localhost' binding"]
    CheckHost -- Yes --> CheckFlag{"Is CAMPUSDESK_LAB_MODE === 'true'?"}
    CheckFlag -- No --> SecureMode["Boot DEFAULT SECURE MODE (:4000 / :4443)\n- DB: data/campusdesk-secure.db\n- Cookie: campusdesk_session\n- Secret: CAMPUSDESK_SECURE_SECRET\n- Lab routes omitted (404)"]
    CheckFlag -- Yes --> CheckEnv{"Is NODE_ENV in ['development', 'test']?"}
    CheckEnv -- No --> AbortEnv["ABORT: Lab mode refuses production/staging/unknown NODE_ENV"]
    CheckEnv -- Yes --> BootLab["Boot ISOLATED LAB MODE (127.0.0.1:4001)\n- DB: data/campusdesk-lab.db\n- Cookie: campusdesk_lab_session\n- Secret: CAMPUSDESK_LAB_SECRET\n- Synthetic fixtures only + Prominent CLI/UI warning banner"]
```

### Invariant Rules
1. **Strict Loopback String Check:** Both secure and lab servers validate `process.env.HOST === '127.0.0.1'` (exact string equality) and immediately exit with a non-zero fatal code if configured to bind to `0.0.0.0`, `localhost`, `::`, or any LAN/WAN IP.
2. **`NODE_ENV` Allowlist Gate:** Lab mode requires `NODE_ENV` to be explicitly `'development'` or `'test'`. Startup aborts immediately if `NODE_ENV` is `'production'`, `'staging'`, unset, or any unrecognized value.
3. **Explicit Opt-In Gate:** Lab mode requires `CAMPUSDESK_LAB_MODE === 'true'`. If absent, undefined, or set to any other value, the server defaults to Secure Mode.
4. **Separate Databases, Cookies & Session Secrets:**
   - **Secure Mode:** `data/campusdesk-secure.db`, cookie `campusdesk_session`, secret `CAMPUSDESK_SECURE_SECRET`, port `4000` (or `4443` TLS).
   - **Lab Mode:** `data/campusdesk-lab.db`, cookie `campusdesk_lab_session`, secret `CAMPUSDESK_LAB_SECRET`, port `4001`.
   - Separate cookie names prevent host-scoped `127.0.0.1` browser cookie clobbering during side-by-side verification. Database files, connection handles, and session secrets are never shared.
5. **Strict Module & UI Isolation (`lab/vulnerable/`):**
   - Vulnerable API endpoints reside strictly in `lab/vulnerable/routes/`.
   - The `CD-LAB-03` unencoded HTML view (`GET /lab/complaints/:id/view`) resides strictly in `lab/vulnerable/ui/` served on `:4001`.
   - `apps/web` and `apps/api` core modules MUST contain **zero** `if (labMode)` branches and **zero** `dangerouslySetInnerHTML` usages. In Secure Mode, `lab/vulnerable/` is never imported or mounted, and all `/lab/*` and `/lab/api/*` requests return `HTTP 404 Not Found`.
6. **Synthetic Data Policy:** Real student, faculty, or institutional identities, credentials, or grievances are strictly prohibited. All seeded data uses fictional names, synthetic `@campus.edu` emails, and fabricated complaints.

---

## 3. Deliberately Vulnerable Laboratory Catalogue

The five lab vulnerabilities are scoped and contained as follows:

| Lab Finding ID | Vulnerability Classification | Vulnerable Endpoint / Route in Lab Mode (`:4001`) | Containment & Non-Destructive Proof Boundary | Secure Mode Behavior (`:4000`) |
| :--- | :--- | :--- | :--- | :--- |
| **`CD-LAB-01`** | Broken Object-Level Authorization (BOLA / IDOR) | `GET /lab/api/complaints/:id` | Direct query by ID without checking `created_by` or `department_id`. Proof uses synthetic test student fetching another synthetic student's complaint. | `GET /api/complaints/:id` returns `HTTP 404 Not Found`; SQL enforces `WHERE id = ? AND created_by = ?`. |
| **`CD-LAB-02`** | Broken Function-Level Authorization (BFLA) | `POST /lab/api/complaints/:id/assign` | Missing role authorization check allowing a student to assign a ticket. Proof submits assignment from synthetic student account. | `POST /api/complaints/:id/assign` returns `HTTP 403 Forbidden`; enforces HOD role and same-department active faculty match. |
| **`CD-LAB-03`** | Stored Cross-Site Scripting (Stored XSS) | `POST /lab/api/complaints` & `GET /lab/complaints/:id/view` (`lab/vulnerable/ui/`) | Isolated lab HTML view renders complaint description unencoded (zero `dangerouslySetInnerHTML` in `apps/web`). Proof injects harmless local marker `<b id="xss-marker">TEST</b>` (or inert lab-scoped DOM marker). **Zero external callbacks, `fetch`, `document.cookie`, or credential harvesting.** | React 19 SPA renders text nodes with contextual escaping; Helmet CSP (`script-src 'self'`) blocks inline script execution. |
| **`CD-LAB-04`** | SQL Injection (Read-Only Bounded Search) | `GET /lab/api/complaints/search?q=...` | Dynamically interpolates `q` into SQL `WHERE` clause executed **exclusively via single-statement `db.prepare(sql).all()`** (`db.exec()` strictly forbidden). Projects **only non-sensitive summary fields** (`id, ticket_ref, subject, status` — no `SELECT *`, no `users`/`sessions` joins) with hard `LIMIT 5`. Proof uses bounded read-only boolean input (e.g., `nonexistent' OR '1'='1`). **Zero `DROP`, `UPDATE`, `DELETE`, stacked queries, or full-table dumping.** | `GET /api/complaints?q=...` validates `q` with Zod (max 100 chars), enforces role SQL `WHERE`, and uses parameterized `LIKE ? ESCAPE '\'` (escaping `%`, `_`, `\`). |
| **`CD-LAB-05`** | Authentication Abuse & User Enumeration | `POST /lab/api/auth/login` | Differentiates error messages (`"User not found"` vs `"Wrong password"`) and omits rate limiting. Proof submits 6 requests to verify message divergence and absence of `429` throttling. | `POST /api/auth/login` returns uniform `401 INVALID_CREDENTIALS` (`"Invalid email or password."`), executes dummy async `scrypt`, and enforces composite `(ip, email)` `429 RATE_LIMITED` throttling. |

---

## 4. Ethical Rules of Engagement for Testers & Automated Agents

1. **Localhost Scope:** Testing is authorized strictly against `127.0.0.1:4000` (Secure), `127.0.0.1:4443` (TLS Demo), `127.0.0.1:5173` (Vite Dev), and `127.0.0.1:4001` (Lab). Never target university infrastructure, cloud domains, third-party APIs, or external networks.
2. **Zero Data Exfiltration:** Never dump, export, or transmit database contents outside the local test environment.
3. **No Persistent Backdoors:** Do not create rogue administrator accounts, webshells, or persistent secondary exploits.
4. **Controlled Traffic Rate:** Automated scanners (ZAP, Nuclei, Bruno, Playwright) must run at low concurrency (`--workers=1` for Playwright, passive/non-destructive tags only for ZAP/Nuclei) to prevent resource starvation.
5. **Clean Teardown:** After laboratory verification, the lab database can be wiped and re-seeded cleanly using `npm run db:seed:lab`.
