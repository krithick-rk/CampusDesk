# CampusDesk — Secure University Student Services & Grievance Management System

> **ACADEMIC & EDUCATIONAL SECURITY NOTICE**  
> **Course:** Web Application Security (CIA 3)  
> **Status:** Hardened Reference Implementation & Isolated Educational Security Laboratory  
> **CRITICAL WARNING:** This repository includes an opt-in, intentionally vulnerable laboratory (`lab/vulnerable/`, started only via `npm run dev:lab` with `CAMPUSDESK_LAB_MODE=true` in `development`/`test`). **THE VULNERABLE LAB MUST NEVER BE DEPLOYED TO PRODUCTION, EXPOSED TO THE INTERNET, OR BOUND TO NON-LOOPBACK INTERFACES.**

---

## 1. Project Overview

**CampusDesk** is a full-stack university student services and grievance management web application built for **CIA 3 — Web Application Security**. It replaces informal grievance channels with a role-scoped, auditable workflow while demonstrating the complete secure software engineering lifecycle:

1. **Hardened Default Application (`apps/web` + `apps/api`):** Salted async `scrypt` authentication, SHA-256 hashed 256-bit opaque server-side sessions (`HttpOnly; SameSite=Strict`), HMAC CSRF synchronizer tokens + Origin allowlisting, SQL-scoped RBAC/ABAC authorization, strict `zod@4.6.7` validation, parameterized SQLite queries (`WAL` + `BEGIN IMMEDIATE`), React 19 contextual output encoding, Helmet CSP headers, sliding-window login rate limiting, and append-only SQLite audit triggers.
2. **Isolated Vulnerability Lab (`lab/vulnerable/`):** Opt-in loopback-only server (`127.0.0.1:4001`) safely demonstrating five OWASP vulnerabilities (`CD-LAB-01` BOLA, `CD-LAB-02` BFLA, `CD-LAB-03` Stored XSS, `CD-LAB-04` SQLi, `CD-LAB-05` User Enumeration & Unthrottled Auth) on synthetic `@campus.edu` fixtures.
3. **End-to-End VAPT, Remediation & Independent Verification:** Automated unit (`46`), API (`27`), lab (`8`), remediation (`5`), Phase 6 verification (`9`), and Playwright Chromium E2E (`6` specs) suites with `0` production dependency vulnerabilities.

---

## 2. Main Features & Role Responsibilities

| Role | Capabilities & Enforced Boundaries |
| :--- | :--- |
| **Student** | Submit grievances (`CD-YYYY-NNNN`), track own complaints & status history, post `student_visible` replies, close or reopen own resolved tickets (within 7 days), and view personal notifications. Cannot access peer complaints or `internal_staff` notes. |
| **Faculty** | View and process **only** complaints assigned to them within their department, add `student_visible` or `internal_staff` notes, and transition `assigned -> in_progress -> resolved`. Cannot assign tickets. |
| **Head of Department (HOD)** | View all complaints in own department, triage (`submitted -> triaged`), update priority/category, assign/reassign active same-department faculty, transition status, and inspect department metrics. |
| **Administrator** | Manage users, roles, departments, categories, aggregate metrics, and append-only `audit_events`. Routine `/api/complaints` access is denied (`403`); exceptional support reads require `support_access_enabled = 1` and a mandatory audited justification reason. |

---

## 3. Technology Stack

- **Runtime & Workspaces:** Node.js `v24.14.1` (`>=24.14.1 <25.0.0`), npm `11.12.1`, TypeScript `^5.8.0`
- **Backend API:** Express `^5.1.0`, Helmet `^8.1.0`, `better-sqlite3` `^13.2.0` (SQLite 3 WAL), `node:crypto` (`scrypt`, `timingSafeEqual`, `randomBytes`)
- **Frontend SPA:** React `^19.1.0`, React DOM `^19.1.0`, Vite `^6.2.0`
- **Shared Contracts:** `@campusdesk/shared` powered by patched **Zod `4.6.7`** (`.strict()` mutation schemas & RFC 4122 UUIDv4 validation)
- **Testing & Assurance:** Node.js Test Runner (`node:test`), `@playwright/test` `^1.52.0` (Chromium), `@axe-core/playwright` `^4.10.0`, Bruno CLI collection, Semgrep rules, `npm audit --omit=dev`

---

## 4. Architecture & Isolation Summary

| Environment | Address | Database | Session Cookie | Startup Gate |
| :--- | :--- | :--- | :--- | :--- |
| **Secure Frontend** | `http://127.0.0.1:5173` | — | — | Default (`npm run dev`) |
| **Secure API** | `http://127.0.0.1:4000` | `data/campusdesk-secure.db` | `campusdesk_session` | `HOST === '127.0.0.1'`, `CAMPUSDESK_LAB_MODE=false` |
| **Vulnerable Lab** | `http://127.0.0.1:4001` | `data/campusdesk-lab.db` | `campusdesk_lab_session` | `HOST === '127.0.0.1'`, `CAMPUSDESK_LAB_MODE=true`, `NODE_ENV` in `['development','test']` |

---

## 5. Repository Structure

```text
CampusDesk/
├── apps/
│   ├── api/                   # Hardened Express 5 REST API (port 4000 / 4443)
│   └── web/                   # React 19 SPA (Vite, port 5173)
├── packages/
│   └── shared/                # Shared Zod 4.6.7 schemas, error codes & state machine
├── database/
│   ├── migrations/            # SQLite 9-table DDL + append-only triggers
│   ├── seeds/                 # Synthetic secure seed & reset scripts
│   └── client.ts              # SQLite connection & PRAGMA enforcement
├── lab/
│   ├── vulnerable/            # Isolated, opt-in vulnerable lab server (port 4001)
│   ├── tests/                 # Lab comparative & VAPT execution scripts
│   ├── reports/               # Phase 3 & Phase 4 VAPT reports (CD-LAB-01..05)
│   └── evidence/              # Lab & VAPT traffic logs and screenshots
├── tests/
│   ├── unit/                  # Crypto, DB integrity, session & Zod 4 unit suites
│   ├── api/                   # Auth, authorization, lifecycle, security & Bruno tests
│   ├── security/              # Phase 5 remediation & Phase 6 verification suites
│   └── e2e/                   # Playwright role journeys & visual evidence specs
├── docs/                      # Architecture specs, CIA 3 Final Report, Demo & Viva guides
├── evidence/                  # Phase 2.5, 2.6, 5 & 6 screenshots, audits & reports
├── .semgrep/                  # Custom local Semgrep SAST rules
├── .env.example               # Safe local environment template (no real secrets)
├── AGENTS.md                  # Binding engineering & lab safety operating rules
└── package.json               # Root npm workspaces & scripts
```

---

## 6. Installation, Environment & Database Setup

```powershell
# 1. Install workspace dependencies
npm install

# 2. Copy .env.example to .env and set local random values (>=32-char secret & >=12-char policy-compliant seed password)
Copy-Item .env.example .env

# 3. Initialize and seed the synthetic secure SQLite database
npm run db:reset:secure
```
*(Never commit `.env`, `data/*.db`, or real credentials to Git.)*

---

## 7. Starting the Secure Application & Running Tests

### Start Secure Application (Default)
```powershell
npm run dev
# Frontend: http://127.0.0.1:5173
# API:      http://127.0.0.1:4000/api/health
```

### Run Verification & Regression Suites
```powershell
npm run typecheck
npm run build
npm run test:unit
npm run test:api
npm run test:lab
npm run test:security
npm run test:e2e
npm audit --omit=dev
```

---

## 8. Starting the Isolated Vulnerable Lab Safely

> **WARNING:** For local academic demonstration on `127.0.0.1` only. Shut down immediately after demonstration (`Ctrl + C`).

```powershell
npm run db:reset:lab
$env:CAMPUSDESK_LAB_MODE="true"; $env:NODE_ENV="development"; $env:HOST="127.0.0.1"; npm run dev:lab
# Lab Dashboard: http://127.0.0.1:4001/lab
```

---

## 9. Master Documentation & Evidence Links

### CIA 3 Final Submission Documents
- **[CIA 3 Final Consolidated Report](./docs/CIA3_FINAL_REPORT.md)**
- **[Master Consolidated Evidence Index](./docs/FINAL_EVIDENCE_INDEX.md)**
- **[Faculty Demonstration Guide](./docs/PROJECT_DEMONSTRATION_GUIDE.md)**
- **[CIA 3 Viva Voce Questions & Answers](./docs/CIA3_VIVA_QUESTIONS.md)**

### Technical Specifications & Phase Reports
- [Architecture](./docs/ARCHITECTURE.md) · [Data Dictionary](./docs/DATA_DICTIONARY.md) · [Permission Matrix](./docs/PERMISSION_MATRIX.md) · [API Contract](./docs/API_CONTRACT.md) · [Security Design](./docs/SECURITY_DESIGN.md) · [Lab Safety](./docs/LAB_SAFETY.md) · [Test Plan](./docs/TEST_PLAN.md) · [Technical Decisions](./docs/TECHNICAL_DECISIONS.md)
- [Phase 4 VAPT Summary](./lab/reports/VAPT_SUMMARY.md) · [Phase 5 Remediation Report](./evidence/remediation/PHASE-5-REMEDIATION-REPORT.md) · [Phase 6 Independent Security Report](./evidence/phase-6/PHASE-6-SECURITY-TEST-REPORT.md)
