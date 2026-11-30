# CampusDesk — Isolated Vulnerability Laboratory (`lab/`)

> **WARNING:** This module contains intentionally vulnerable software demonstrations (`CD-LAB-01` through `CD-LAB-05`) designed strictly for academic security evaluation under the CIA 3 Web Application Security curriculum. **DO NOT expose this server to public networks or run it against production systems.**

---

## 1. Laboratory Purpose & Isolation Boundary

The Vulnerability Lab allows reproducible demonstration and empirical verification of classic OWASP vulnerabilities on synthetic data, followed by side-by-side verification of their remediations in Secure Mode (`http://127.0.0.1:4000`).

### Mandatory Isolation Invariants
- **Strict Loopback Only:** Binds exclusively to `127.0.0.1:4001`. Never binds to `0.0.0.0`, `localhost`, or LAN interfaces.
- **Explicit Opt-in Flag:** Requires `CAMPUSDESK_LAB_MODE=true` and `NODE_ENV` in `['development', 'test']`.
- **Separate Database:** Operates exclusively on `data/campusdesk-lab.db`. Never reads or touches `campusdesk-secure.db`.
- **Separate Session Cookie:** Uses `campusdesk_lab_session` (isolated from `campusdesk_session`).
- **Separate Secret Key:** Uses `CAMPUSDESK_LAB_SECRET` (isolated from `CAMPUSDESK_SECURE_SECRET`).
- **Synthetic Data Only:** Seeded with `@campus.edu` fixtures; zero real student data.

---

## 2. Quick Start Commands

### 1. Seed or Reset Lab Database
```bash
# Seed synthetic lab fixtures
npm run db:seed:lab

# Reset lab database (wipes and re-seeds data/campusdesk-lab.db safely)
npm run db:reset:lab
```

### 2. Start the Vulnerability Lab Server
```bash
# Starts the lab server on http://127.0.0.1:4001
npm run dev:lab
```
Once started, visit: `http://127.0.0.1:4001/lab` to access the interactive Vulnerability Lab Dashboard.

### 3. Run Automated Lab Vulnerability Tests
```bash
# Executes the full comparative lab test suite (LAB-01 through LAB-09)
npm run test:lab
```

### 4. Stop the Lab Server
Press `Ctrl + C` in the terminal session running `npm run dev:lab`.

---

## 3. Approved Vulnerability Demonstration Catalogue

| ID | Vulnerability Title | Category / OWASP | Lab Endpoint (`:4001`) | Secure Remediation Reference (`:4000`) |
|---|---|---|---|---|
| **`CD-LAB-01`** | Broken Object-Level Authorization (BOLA / IDOR) | OWASP API1:2023 (CWE-639) | `GET /lab/api/complaints/:id` | `GET /api/complaints/:id` returns 404 via `WHERE created_by = ?` |
| **`CD-LAB-02`** | Broken Function-Level Authorization (BFLA) | OWASP API5:2023 (CWE-285) | `POST /lab/api/complaints/:id/assign` | `POST /api/complaints/:id/assign` returns 403 via `requireHod` check |
| **`CD-LAB-03`** | Stored Cross-Site Scripting (Stored XSS) | OWASP A03:2021 (CWE-79) | `GET /lab/complaints/:id/view` | React 19 contextual DOM encoding + Helmet CSP |
| **`CD-LAB-04`** | SQL Injection (Read-Only Bounded Search) | OWASP A03:2021 (CWE-89) | `GET /lab/api/complaints/search?q=...` | Parameterized `better-sqlite3` statements (`LIKE ? ESCAPE '\'`) |
| **`CD-LAB-05`** | Authentication Abuse & User Enumeration | OWASP A07:2021 (CWE-204/307) | `POST /lab/api/auth/login` | Uniform 401 response + dummy async scrypt + 429 rate limit |

---

## 4. Synthetic Lab Test Credentials

All synthetic accounts use the standard lab password: **`LabPassword123!`**

- **Student 1:** `student1@campus.edu` (Computer Science & Engineering)
- **Student 2:** `student2@campus.edu` (Computer Science & Engineering)
- **Faculty 1:** `faculty1@campus.edu` (Dr. Priya Nair — CSE)
- **Faculty 2:** `faculty2@campus.edu` (Prof. David Clark — ECE)
- **HOD:** `hod.cse@campus.edu` (Prof. Alan Turing — HOD CSE)
- **Admin:** `admin@campus.edu` (Security Lab Administrator)

---

## 5. Documentation & Evidence Links

- **Lab Architecture:** [lab/LAB_ARCHITECTURE.md](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/LAB_ARCHITECTURE.md)
- **Evidence Index:** [lab/evidence/LAB_EVIDENCE_INDEX.md](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/LAB_EVIDENCE_INDEX.md)
- **Individual Vulnerability Reports:**
  - [CD-LAB-01 Report](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-01.md)
  - [CD-LAB-02 Report](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-02.md)
  - [CD-LAB-03 Report](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-03.md)
  - [CD-LAB-04 Report](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-04.md)
  - [CD-LAB-05 Report](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/reports/CD-LAB-05.md)
