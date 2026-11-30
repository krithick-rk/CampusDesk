# CampusDesk — Laboratory Technical Architecture & Isolation Specification

> **Document Version:** 1.0  
> **Target System:** Local Educational Testing Lab (`http://127.0.0.1:4001`)  
> **Author:** DevSecOps Coordinator & Security Architecture Specialist  

---

## 1. Architectural Isolation Overview

The CampusDesk Vulnerability Laboratory (`lab/`) is an isolated, opt-in subsystem engineered to execute independently of the default production-ready application (`apps/`). The architecture strictly guarantees that no intentionally vulnerable route, handler, or unencoded template can be accessed, loaded, or executed in Secure Mode.

```
+-------------------------------------------------------------------------------+
|                             LOCAL HOST (127.0.0.1)                            |
|                                                                               |
|   +------------------------------------+   +-------------------------------+  |
|   |         SECURE APPLICATION         |   |      VULNERABILITY LAB        |  |
|   |   (Default Boot: Port 4000/5173)   |   | (CAMPUSDESK_LAB_MODE=true: :4001) |
|   +------------------------------------+   +-------------------------------+  |
|   | - apps/api/src/server.ts           |   | - lab/vulnerable/api/server.ts|  |
|   | - apps/web/ (React 19 SPA)         |   | - lab/vulnerable/web/ (UI)    |  |
|   | - Cookie: campusdesk_session       |   | - Cookie: campusdesk_lab_sess |  |
|   | - Secret: CAMPUSDESK_SECURE_SECRET |   | - Secret: CAMPUSDESK_LAB_SEC  |  |
|   | - DB: data/campusdesk-secure.db    |   | - DB: data/campusdesk-lab.db  |  |
|   | - Strict CSP, Parameterized SQL    |   | - Zero CSP, Dynamic SQL (LIM) |  |
|   | - Zero lab imports (404 on /lab/*) |   | - CD-LAB-01..05 Demonstrations|  |
|   +------------------------------------+   +-------------------------------+  |
+-------------------------------------------------------------------------------+
```

---

## 2. Mandatory Isolation Invariants

### 1. Zero Code Coupling
- Core packages (`apps/api`, `apps/web`, `packages/shared`) have **zero import dependencies** on `lab/vulnerable/`.
- No `if (labMode)` conditional branching exists within the secure business logic or database repositories. In Secure Mode, all `/lab/*` requests return `HTTP 404 Not Found`.

### 2. State & Persistence Separation
- **Secure Store:** `data/campusdesk-secure.db` (enforces full WAL, foreign keys, and append-only audit triggers).
- **Lab Store:** `data/campusdesk-lab.db` (contains synthetic `@campus.edu` fixtures only).
- Database connection handles are never shared. Database reset commands (`npm run db:reset:lab`) assert that the target path does not match `secure.db`.

### 3. Session & Cryptographic Cookie Isolation
- **Secure Cookie:** `campusdesk_session` with secret `CAMPUSDESK_SECURE_SECRET`.
- **Lab Cookie:** `campusdesk_lab_session` with secret `CAMPUSDESK_LAB_SECRET`.
- Session tokens are host-isolated; attempting to present a lab session cookie to the secure API results in `HTTP 401 UNAUTHENTICATED`, and vice-versa.

### 4. Fail-Closed Network & Environment Gates
- **Loopback Enforcement:** Both secure and lab servers enforce `process.env.HOST === '127.0.0.1'` (exact string equality). Any attempt to bind to `0.0.0.0`, `localhost`, LAN, or public interfaces immediately aborts the process.
- **Environment Allowlist:** Lab Mode requires `NODE_ENV` in `['development', 'test']` and `CAMPUSDESK_LAB_MODE === 'true'`. It refuses to boot in `production`, `staging`, or undefined environments.

---

## 3. Directory Layout

```
lab/
├── README.md                          # Quick start guide and commands
├── LAB_ARCHITECTURE.md                # This specification
├── vulnerable/                        # Vulnerable implementation modules
│   ├── api/
│   │   └── server.ts                  # Isolated lab Express server (:4001)
│   ├── config/
│   │   └── env.ts                     # Fail-closed lab configuration gates
│   ├── database/
│   │   └── connection.ts              # better-sqlite3 connection to lab.db
│   ├── middleware/
│   │   └── auth.ts                    # Lab session resolution & cookie parser
│   ├── routes/
│   │   ├── auth.ts                    # CD-LAB-05 User enum & unthrottled login
│   │   └── complaints.ts              # CD-LAB-01 BOLA, CD-LAB-02 BFLA, CD-LAB-04 SQLi
│   ├── seed/
│   │   ├── seed-lab.ts                # Synthetic fixtures seed script
│   │   └── reset-lab.ts               # Safe lab database reset script
│   ├── ui/
│   │   └── view.ts                    # CD-LAB-03 Unencoded complaint view
│   └── web/
│       └── dashboard.ts               # Interactive security lab UI
├── tests/
│   └── lab-vulnerabilities.test.ts    # Automated test suite (LAB-01..09)
├── evidence/
│   ├── LAB_EVIDENCE_INDEX.md          # Master evidence catalogue
│   └── screenshots/                   # Playwright full-resolution PNG artifacts
└── reports/                           # Formal vulnerability dossiers
    ├── CD-LAB-01.md
    ├── CD-LAB-02.md
    ├── CD-LAB-03.md
    ├── CD-LAB-04.md
    └── CD-LAB-05.md
```

---

## 4. Verification & Testing

Every lab vulnerability is accompanied by an automated regression test in `lab/tests/lab-vulnerabilities.test.ts` that asserts:
1. The vulnerable behavior executes as intended under `:4001`.
2. The exact same attack payload is neutralized and fails safely in Secure Mode under `:4000`.
3. Complete cross-environment cookie and session rejection.
