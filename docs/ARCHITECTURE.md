# CampusDesk — System Architecture Specification

**Document Version:** 1.1  
**Target Runtime:** Node.js `v24.14.1` (24 LTS x64) / Windows 11  
**Project:** CampusDesk — Secure University Student Services and Grievance Management System

---

## 1. Executive Summary

CampusDesk is architected as a modular, secure-by-default multi-tier web application adhering to the principle of least privilege, defense-in-depth, and strict server-authoritative control. The architecture cleanly separates user presentation (React 19 Single Page Application) from business logic, data access, and security enforcement (Express 5 REST API), backed by an embedded SQLite relational database (`better-sqlite3 ^13.2.0`), while isolating intentional laboratory demonstrations strictly inside `lab/vulnerable/` and `campusdesk-lab.db`.

---

## 2. Logical Architecture

```mermaid
flowchart TD
    subgraph ClientTier["Client Tier (SPA)"]
        Browser["Web Browser (Localhost User)"]
        UI["React 19 SPA (Vite 6, TypeScript)\n- Role-specific UI views\n- Contextual output encoding\n- In-memory CSRF token state"]
    end

    subgraph Boundary["Trust Boundary & Transport Pipeline"]
        HTTP["HTTP / TLS Loopback (127.0.0.1:4000 / :4443)"]
        ViteProxy["Vite Dev Proxy (127.0.0.1:5173 -> 127.0.0.1:4000)"]
    end

    subgraph ServerTier["Server Tier (Express 5 API)"]
        Pipeline["Ordered Security Middleware Pipeline\n1. Request Correlation ID (X-Request-Id)\n2. Security Headers (Helmet; hsts: false in HTTP dev)\n3. Body Size (100KB) & Content-Type: application/json\n4. Strict CORS & Exact ALLOWED_ORIGINS Check\n5. Composite Rate Limiter ((ip, email) & ip)\n6. Session Cookie Validation (Hashed Lookup + is_active)\n7. CSRF Synchronizer Token (HMAC-derived, timingSafeEqual)\n8. Tier-1 RBAC Enforcement\n9. Zod .strict() Input Schema Validation"]
        ServiceLayer["Application Services Layer\n- AuthService (async scrypt + dummy hash)\n- ComplaintService (BEGIN IMMEDIATE + ticket_ref)\n- AdminService (support access + session revocation)\n- NotificationService\n- AuditService"]
        RepoLayer["Data Repository Layer (Parameterized SQL + SQL ABAC Scoping)"]
    end

    subgraph LabTier["Isolated Lab Tier (CAMPUSDESK_LAB_MODE=true Only, :4001)"]
        LabModule["lab/vulnerable/\n- routes/ (CD-LAB-01, 02, 04, 05)\n- ui/ (CD-LAB-03 isolated HTML view)"]
    end

    subgraph DataTier["Data Persistence Tier (WAL + foreign_keys=ON + busy_timeout=5000)"]
        DB_Secure[("data/campusdesk-secure.db\n(Default Secure Store)")]
        DB_Lab[("data/campusdesk-lab.db\n(Opt-in Synthetic Lab Store)")]
    end

    Browser --> UI
    UI --> ViteProxy
    ViteProxy --> HTTP
    HTTP --> Pipeline
    Pipeline --> ServiceLayer
    ServiceLayer --> RepoLayer
    RepoLayer --> DB_Secure
    HTTP -.->|Lab Mode Only (:4001)| LabModule
    LabModule -.->|Lab Mode Only| DB_Lab
```

> **Architectural Rule:** `ServiceLayer` never bypasses `RepoLayer` to query `DB_Secure` directly. Every data access call passes through `RepoLayer` parameterized statements enforcing ownership/department SQL `WHERE` filters and `internal_staff` visibility exclusion for non-staff callers.

---

## 3. Request Processing Pipeline

Every API request arriving at the secure server passes through an ordered middleware pipeline before reaching any route handler:

```mermaid
sequenceDiagram
    autonumber
    actor Client as Browser / Client
    participant MW as Security Middleware Pipeline
    participant Auth as Session & CSRF Engine
    participant AuthZ as Tier-1 RBAC Guard
    participant Val as Zod .strict() Validator
    participant Svc as Service Layer
    participant Repo as Repository Layer (SQL Scoping)
    participant DB as SQLite (WAL + FK ON)
    participant Audit as Audit Logger

    Client->>MW: HTTP Request (Method, Path, Cookie, Headers, Body)
    MW->>MW: Attach Request-ID (UUIDv4 X-Request-Id)
    MW->>MW: Enforce Security Headers (Helmet; HSTS on :4443 only)
    MW->>MW: Enforce Request Body Limit (max 100KB -> 413) & JSON Content-Type
    MW->>MW: Validate Origin / new URL(referer).origin against ALLOWED_ORIGINS
    MW->>MW: Check Composite Rate Limiter ((ip, email) & ip -> 429)

    alt Public Login Endpoint (POST /api/auth/login)
        Note over MW,Auth: Exempt from X-CSRF-Token (no pre-login session);<br/>enforces ALLOWED_ORIGINS + JSON Content-Type + strict CORS
        MW->>Val: Validate Login Schema (Zod .strict())
        Val-->>Svc: Verified Email & Password
        Svc->>DB: Async scrypt (real or dummy hash) + timingSafeEqual
        Svc->>DB: Revoke prior session cookie (if any) + create session (token_hash, csrf_secret)
    else Protected Endpoint
        MW->>Auth: Parse Session Cookie (campusdesk_session)
        Auth->>DB: Query sessions JOIN users (token_hash, revoked_at IS NULL, u.is_active = 1)
        DB-->>Auth: Active Session & User Record
        Auth->>Auth: Verify Idle (<= 30m) & Absolute (<= 8h) Expiry; throttle last_seen_at (>= 60s)
        Auth-->>MW: Attach req.user (id, role, departmentId, supportAccessEnabled)

        opt State-Changing Method (POST, PUT, PATCH, DELETE)
            MW->>Auth: Validate X-CSRF-Token via HMAC-SHA256(csrf_secret, session.id) & timingSafeEqual
            Auth-->>MW: Token Valid (or 403 CSRF_VALIDATION_FAILED)
        end

        MW->>AuthZ: Check Tier-1 Function/Role Permission (or 403 FORBIDDEN / SUPPORT_ACCESS_REQUIRED)
        AuthZ-->>MW: Permission Granted
        MW->>Val: Validate req.params (UUIDv4), req.query, req.body (.strict())
        Val-->>MW: Sanitized & Typed Data
        MW->>Svc: Invoke Domain Service (BEGIN IMMEDIATE for multi-table writes)
        Svc->>Repo: Parameterized Query (Tier-2 SQL Ownership / Dept Scoping + internal_staff filter)
        Repo->>DB: Execute Prepared Statement
        DB-->>Repo: Scoped Result (or empty -> 404 NOT_FOUND)
        Repo-->>Svc: Domain DTO
    end

    opt Security-Relevant Mutation or Audited Support Read
        Svc->>Audit: Record Audit Event (Same BEGIN IMMEDIATE transaction; fail-closed)
        Audit->>DB: Insert into audit_events (metadata_minimized)
    end

    Svc-->>Client: Safe JSON Envelope { success: true, data, meta: { requestId, timestamp } }
```

---

## 4. Network Layout & Boundary Containment

1. **Strict Loopback Binding:**
   - All development, single-origin, HTTPS demo, and lab servers verify `HOST === '127.0.0.1'` at startup.
   - Binding to `0.0.0.0`, `localhost`, `::`, LAN addresses, or WAN interfaces is programmatically blocked at server bootstrap (fail-closed exit).
2. **Execution Profiles & Exact `ALLOWED_ORIGINS` Allowlists:**
   - **Development (Vite Proxy):**
     - Frontend Vite Dev Server runs on `http://127.0.0.1:5173`.
     - Secure Express API runs on `http://127.0.0.1:4000` (`VITE_API_TARGET=http://127.0.0.1:4000` proxies `/api` same-origin).
     - `ALLOWED_ORIGINS = ['http://127.0.0.1:5173', 'http://127.0.0.1:4000']`, Helmet `hsts: false`.
   - **Single-Origin HTTP Mode:**
     - Express serves pre-compiled SPA assets (`apps/web/dist`) and `/api` on `http://127.0.0.1:4000`.
     - `ALLOWED_ORIGINS = ['http://127.0.0.1:4000']`, Helmet `hsts: false`.
   - **Local HTTPS Demonstration Profile (`npm run start:https`):**
     - Express serves SPA + `/api` over TLS on `https://127.0.0.1:4443` using a local self-signed certificate.
     - `ALLOWED_ORIGINS = ['https://127.0.0.1:4443']` (strictly excluding plain `http://` and `:5173`).
     - Enables `Secure` cookies and `Strict-Transport-Security`. Verified in ephemeral Playwright/incognito contexts so `127.0.0.1` HSTS caching does not upgrade `:5173`/`:4000` HTTP dev traffic.
   - **Isolated Lab Mode (`npm run dev:lab`):**
     - Runs separately on `http://127.0.0.1:4001` (`CAMPUSDESK_LAB_MODE=true`, `NODE_ENV` in `['development', 'test']`).
     - `ALLOWED_ORIGINS = ['http://127.0.0.1:4001', 'http://127.0.0.1:5173']` (when Vite proxies to `:4001`) or `['http://127.0.0.1:4001']` standalone; Helmet `hsts: false`.

---

## 5. Repository Monorepo Architecture

CampusDesk utilizes an npm-workspaces monorepo (`workspaces: ["apps/*", "packages/*"]`) with root-level database, lab, test, and evidence modules resolved via explicit TypeScript path mappings / relative imports:

```text
CampusDesk/
├── apps/
│   ├── api/                   # Express 5 REST API (TypeScript)
│   │   ├── src/
│   │   │   ├── config/        # Environment, ALLOWED_ORIGINS, cookie & loopback guards
│   │   │   ├── middleware/    # requestId, helmet, json/size, origin, rateLimit, auth, csrf, rbac, zod
│   │   │   ├── modules/       # auth, complaints, hod, admin, notifications, audit
│   │   │   ├── db/            # Domain repository layer calling database/client.ts
│   │   │   └── server.ts      # Application entrypoint & bootstrap gates
│   │   └── package.json
│   └── web/                   # React 19 SPA (zero dangerouslySetInnerHTML, zero labMode)
│       ├── src/
│       │   ├── components/    # Reusable accessible UI components (WCAG 2.2 AA)
│       │   ├── pages/         # Role views: Student, Faculty, HOD, Admin
│       │   ├── context/       # Auth, CSRF, and notification React state contexts
│       │   └── api/           # Fetch client attaching X-CSRF-Token on unsafe methods
│       └── package.json
├── packages/
│   └── shared/                # Shared Zod .strict() schemas, error codes & DTO types
│       ├── src/
│       │   ├── schemas/       # Login, complaint, comments, status, assign, admin schemas
│       │   └── types/         # Immutable domain models & API response envelopes
│       └── package.json
├── database/
│   ├── migrations/            # Versioned SQL DDL migrations (9 tables + append-only triggers)
│   ├── seeds/                 # Synthetic secure & lab fixture scripts
│   └── client.ts              # better-sqlite3 (^13.2.0) connection factory & PRAGMA setup
├── lab/
│   └── vulnerable/            # Isolated lab module (CD-LAB-01..05; never imported in secure mode)
│       ├── routes/            # Vulnerable lab API endpoints (/lab/api/*)
│       ├── ui/                # Isolated server-rendered HTML view (/lab/complaints/:id/view)
│       └── README.md          # Lab safety instructions
├── tests/
│   ├── unit/                  # Node test runner unit, crypto, Zod & DB transaction tests
│   ├── api/                   # Bruno collections & API authorization suites
│   └── e2e/                   # Playwright end-to-end & WCAG 2.2 AA specs
├── docs/                      # Authoritative Phase 1A specifications
├── evidence/                  # Sanitized assessment logs, scan reports & test summaries
└── .semgrep/                  # Project-local Semgrep SAST rules
```

---

## 6. Error Handling & Safe Response Envelopes

- **No Information Leakage:** Stack traces, internal file paths, SQL query syntax, and SQLite engine error codes are strictly stripped from client responses.
- **Request Correlation ID:** Every request receives a unique UUIDv4 `X-Request-Id` header and `meta.requestId` JSON field. Internal logs record full diagnostics correlated to this ID.
- **Standardized Response Envelope (Mandatory on ALL responses):**
  ```json
  // Success Response Envelope
  {
    "success": true,
    "data": { ... },
    "meta": {
      "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa",
      "timestamp": "2026-11-30T10:30:00.000Z"
    }
  }

  // Error Response Envelope (e.g., BOLA / Out-of-Scope 404)
  {
    "success": false,
    "error": {
      "code": "NOT_FOUND",
      "message": "Resource not found."
    },
    "meta": {
      "requestId": "d8a1c43b-24b5-4b16-92c2-8419688bc4aa",
      "timestamp": "2026-11-30T10:30:00.000Z"
    }
  }
  ```
  *(See `docs/API_CONTRACT.md` for the canonical Error Code Registry across `400`, `401`, `403`, `404`, `409`, `413`, `429`, and `500`.)*
