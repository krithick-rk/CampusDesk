# Evidence Dossier: CD-LAB-05 — User Enumeration & Unthrottled Logins

**Generated:** 2026-11-30T14:39:26.871Z  
**Target Environment:** Local Controlled Workstation (`127.0.0.1`)  
**Data Classification:** Synthetic Educational Fixtures Only (`@campus.edu`)  

---

## 1. Executive Assessment Summary

- **Vulnerability ID:** `CD-LAB-05`
- **Assessment Status:** Confirmed Genuine & Exploitable in Lab; Prevented in Secure Mode
- **Raw Traffic Log:** [`raw-traffic.json`](./raw-traffic.json)

---

## 2. HTTP Request and Response Traffic Log

### Step 1: 1. Login with nonexistent user in Lab

- **Timestamp:** `2026-11-30T14:39:26.523Z`
- **Target:** `LAB`
- **Endpoint:** `POST /lab/api/auth/login`
- **Status Code:** `401`

#### Request Headers & Body
```http
POST /lab/api/auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "nonexistent.user.999@campus.edu",
  "password": "[REDACTED]"
}
```

#### Response Headers & Body
```http
HTTP/1.1 401
access-control-allow-credentials: true
access-control-allow-headers: Content-Type, Authorization, X-Requested-With
access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
access-control-allow-origin: http://127.0.0.1:4001
connection: keep-alive
content-length: 126
content-type: application/json; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"7e-Am8B4YcoiZbQfJPpdh/tNGGpTfs"
keep-alive: timeout=5
x-powered-by: Express

{
  "success": false,
  "error": "User not found",
  "vulnerability": "CD-LAB-05: Observable message difference confirms email existence"
}
```

**Observation:**  
> VULNERABILITY CONFIRMED: Server returned specific error "User not found" (HTTP 401). Leaks account non-existence.

---

### Step 2: 2. Login with existing user and wrong password in Lab

- **Timestamp:** `2026-11-30T14:39:26.549Z`
- **Target:** `LAB`
- **Endpoint:** `POST /lab/api/auth/login`
- **Status Code:** `401`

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
HTTP/1.1 401
access-control-allow-credentials: true
access-control-allow-headers: Content-Type, Authorization, X-Requested-With
access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
access-control-allow-origin: http://127.0.0.1:4001
connection: keep-alive
content-length: 126
content-type: application/json; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"7e-BoD/KkitUrwpnPGe1vt6ePAYZ8k"
keep-alive: timeout=5
x-powered-by: Express

{
  "success": false,
  "error": "Wrong password",
  "vulnerability": "CD-LAB-05: Observable message difference confirms email existence"
}
```

**Observation:**  
> VULNERABILITY CONFIRMED: Server returned specific error "Wrong password" (HTTP 401). Discloses that student1@campus.edu exists.

---

### Step 3: 3. Rapid 6x failed login sequence in Lab (Rate limit test)

- **Timestamp:** `2026-11-30T14:39:26.704Z`
- **Target:** `LAB`
- **Endpoint:** `POST (x6) /lab/api/auth/login`
- **Status Code:** `401`

#### Request Headers & Body
```http
POST (x6) /lab/api/auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "student1@campus.edu",
  "attempts": 6
}
```

#### Response Headers & Body
```http
HTTP/1.1 401


{
  "statuses": [
    401,
    401,
    401,
    401,
    401,
    401
  ]
}
```

**Observation:**  
> VULNERABILITY CONFIRMED: All 6 requests returned HTTP 401. Zero 429 TOO_MANY_REQUESTS observed. Endpoint lacks rate-limiting.

---

### Step 4: 4. Authentication responses against Secure API

- **Timestamp:** `2026-11-30T14:39:26.758Z`
- **Target:** `SECURE`
- **Endpoint:** `POST /api/auth/login`
- **Status Code:** `401`

#### Request Headers & Body
```http
POST /api/auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "nonexistent vs student1",
  "password": "[REDACTED]"
}
```

#### Response Headers & Body
```http
HTTP/1.1 401
connection: keep-alive
content-length: 194
content-security-policy: default-src 'self';base-uri 'self';font-src 'self';form-action 'self';frame-ancestors 'none';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' 'unsafe-inline';upgrade-insecure-requests;connect-src 'self'
content-type: application/json; charset=utf-8
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"c2-3dkZIxIiF0aWAoLXvIIdU/ToYfk"
keep-alive: timeout=5
origin-agent-cluster: ?1
referrer-policy: strict-origin-when-cross-origin
vary: Origin
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-download-options: noopen
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-request-id: b78b9542-d108-4ba4-b4a3-82922fed32f0
x-xss-protection: 0

{
  "nonexistentResponse": {
    "success": false,
    "error": {
      "code": "INVALID_CREDENTIALS",
      "message": "Invalid email or password."
    },
    "meta": {
      "requestId": "b78b9542-d108-4ba4-b4a3-82922fed32f0",
      "timestamp": "2026-11-30T14:39:26.731Z"
    }
  },
  "existingWrongPwdResponse": {
    "success": false,
    "error": {
      "code": "INVALID_CREDENTIALS",
      "message": "Invalid email or password."
    },
    "meta": {
      "requestId": "5a27d518-630f-40dd-a145-6466f285f12c",
      "timestamp": "2026-11-30T14:39:26.758Z"
    }
  }
}
```

**Observation:**  
> SECURE BEHAVIOR CONFIRMED: Secure API returns uniform error "[object Object]" for both nonexistent and incorrect password scenarios, preventing account enumeration.

---

### Step 5: 5. Rapid 6x failed login sequence against Secure API (Rate limit test)

- **Timestamp:** `2026-11-30T14:39:26.866Z`
- **Target:** `SECURE`
- **Endpoint:** `POST (x6) /api/auth/login`
- **Status Code:** `429`

#### Request Headers & Body
```http
POST (x6) /api/auth/login HTTP/1.1
Content-Type: application/json

{
  "email": "student1@campus.edu",
  "attempts": 6
}
```

#### Response Headers & Body
```http
HTTP/1.1 429


{
  "statuses": [
    401,
    401,
    401,
    401,
    429,
    429
  ]
}
```

**Observation:**  
> SECURE BEHAVIOR CONFIRMED: Rate limiting engaged. Statuses: [401, 401, 401, 401, 429, 429]. HTTP 429 TOO_MANY_REQUESTS triggered.

---


## 3. Comparative Security Analysis

| Evaluation Metric | Vulnerable Lab Mode (`:4001`) | Secure Production Mode (`:4000`) |
| :--- | :--- | :--- |
| **Authentication Enforcement** | Present (session cookie) | Present (session cookie + CSRF) |
| **Access Control Mechanism** | None / Defective | Strict Server-Authoritative Policy |
| **Observed Security Behavior** | Vulnerability reproduced | Secure rejection (404/403/429/Encoded) |
| **Data Integrity / Confidentiality** | Boundary violated | Integrity & Confidentiality preserved |
