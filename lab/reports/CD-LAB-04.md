# Vulnerability Report: CD-LAB-04 — SQL Injection (Read-Only Bounded Search)

> **Vulnerability ID:** `CD-LAB-04`  
> **Course / Assessment:** CIA 3 Web Application Security  
> **Target Environment:** CampusDesk Vulnerability Lab (`http://127.0.0.1:4001`)  
> **Affected Route:** `GET /lab/api/complaints/search?q=...`  
> **Severity:** High  
> **CVSS v3.1 Vector:** `CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:U/C:H/I:N/A:N` (Base Score: 7.5)  
> **OWASP Top 10:** A03:2021 — Injection (SQL Injection)  
> **CWE:** CWE-89: Improper Neutralization of Special Elements used in an SQL Command  

---

## 1. Description & Technical Analysis

SQL Injection occurs when untrusted user input is directly concatenated or interpolated into a database command rather than passed as a parameterized value.

In `CD-LAB-04`, the search route dynamically interpolates the `q` query parameter into a SQL `WHERE` clause:
```ts
const sql = `SELECT id, ticket_ref, subject, status FROM complaints WHERE subject = '${q}' OR subject LIKE '%${q}%' LIMIT 5`;
const rows = db.prepare(sql).all();
```

### Strict Non-Destructive Lab Safety Containment
In strict accordance with `docs/LAB_SAFETY.md` and `AGENTS.md` §3:
1. Executed **strictly via single-statement `db.prepare(sql).all()`** (`db.exec()` is strictly forbidden, preventing stacked statements or table drops).
2. Projects **only non-sensitive summary fields** (`id, ticket_ref, subject, status` — zero `users`, passwords, or session joins).
3. Enforces a hard **`LIMIT 5`** ceiling in the SQL query itself, preventing full database dumping or denial of service.

---

## 2. Controlled Proof-of-Concept & Reproduction

### Prerequisites
- Lab server running on `http://127.0.0.1:4001`.
- Safe boolean injection payload: `nonexistent' OR '1'='1`.

### Reproduction Steps
1. Execute search query via HTTP:
   ```http
   GET /lab/api/complaints/search?q=nonexistent'%20OR%20'1'='1 HTTP/1.1
   Host: 127.0.0.1:4001
   ```

### Observed Vulnerable Result
The boolean condition `'1'='1'` evaluates to true for every record in the table, forcing the query to return the top 5 records regardless of whether their subject matches `nonexistent`:
```json
HTTP/1.1 200 OK
Content-Type: application/json

{
  "success": true,
  "vulnerability": "CD-LAB-04: Unsanitized search parameter dynamically interpolated into SQL statement",
  "queryExecuted": "SELECT id, ticket_ref, subject, status FROM complaints WHERE subject = 'nonexistent' OR '1'='1' OR subject LIKE '%nonexistent' OR '1'='1%' LIMIT 5",
  "count": 4,
  "items": [
    { "id": "11111111-1111-4111-8111-000000000001", "ticket_ref": "LAB-2026-0001", "subject": "Lab A Workstation Memory Fault", "status": "submitted" },
    { "id": "11111111-1111-4111-8111-000000000002", "ticket_ref": "LAB-2026-0002", "subject": "Hostel WiFi Connectivity Issue", "status": "submitted" },
    { "id": "11111111-1111-4111-8111-000000000003", "ticket_ref": "LAB-2026-0003", "subject": "Library Study Room AC Defect", "status": "submitted" },
    { "id": "11111111-1111-4111-8111-000000000004", "ticket_ref": "LAB-2026-0004", "subject": "Projector Bulb Blown in Seminar Hall", "status": "in_progress" }
  ]
}
```

---

## 3. Security Impact

- **Confidentiality:** High. Bypasses application search filters and reveals records the user was not searching for. In an unconstrained system, SQLi can lead to unauthorized data exfiltration, authentication bypass, or data tampering.

---

## 4. Remediation & Secure Architecture

In Secure Mode (`apps/api/src/db/complaintRepo.ts`):
1. Parameterized Statements: All user inputs are bound safely as statement parameters using `better-sqlite3` prepared statements:
   ```ts
   const stmt = db.prepare(`SELECT ... FROM complaints WHERE subject LIKE ? ESCAPE '\\'`);
   stmt.all(`%${escapedQuery}%`);
   ```
2. Metacharacter Escaping: Special LIKE characters (`%`, `_`, `\`) are escaped before parameter binding.
3. Strict Schema Validation: `complaintListQuerySchema` restricts `q` length to a maximum of 100 characters.

---

## 5. Evidence Reference

- Screenshot: [lab/evidence/screenshots/lab-05-sqli.png](file:///D:/University/8%20sem/web%20application%20security/CIA/WebApp/lab/evidence/screenshots/lab-05-sqli.png)
- Automated Test: `lab/tests/lab-vulnerabilities.test.ts` (Test Case: `LAB-04`)
