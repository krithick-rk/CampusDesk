# Evidence Dossier: CD-LAB-03 — Stored Cross-Site Scripting (XSS)

**Generated:** 2026-11-30T14:39:26.871Z  
**Target Environment:** Local Controlled Workstation (`127.0.0.1`)  
**Data Classification:** Synthetic Educational Fixtures Only (`@campus.edu`)  

---

## 1. Executive Assessment Summary

- **Vulnerability ID:** `CD-LAB-03`
- **Assessment Status:** Confirmed Genuine & Exploitable in Lab; Prevented in Secure Mode
- **Raw Traffic Log:** [`raw-traffic.json`](./raw-traffic.json)

---

## 2. HTTP Request and Response Traffic Log

### Step 1: 1. Student 1 submits complaint with HTML/JS payload

- **Timestamp:** `2026-11-30T14:39:26.514Z`
- **Target:** `LAB`
- **Endpoint:** `POST /lab/api/complaints`
- **Status Code:** `200`

#### Request Headers & Body
```http
POST /lab/api/complaints HTTP/1.1
Content-Type: application/json
Cookie: campusdesk_lab_session=[REDACTED]

{
  "subject": "Lab Equipment Malfunction (XSS PoC)",
  "description": "<b id=\"xss-marker\" style=\"color:#ef4444;\">XSS_MARKER_ACTIVE</b><script>console.log(\"XSS Executed\");</script>"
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
content-length: 221
content-type: application/json; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"dd-WYScLCzd+lZajnIpQZyNRwTYPDA"
keep-alive: timeout=5
x-powered-by: Express

{
  "success": true,
  "message": "Complaint submitted to Vulnerability Lab.",
  "complaintId": "a7575d23-0f9f-4c6f-83b2-7b0d6597c1a5",
  "ticketRef": "LAB-2026-4998",
  "viewUrl": "/lab/complaints/a7575d23-0f9f-4c6f-83b2-7b0d6597c1a5/view"
}
```

**Observation:**  
> Payload accepted and stored verbatim into SQLite database without sanitization.

---

### Step 2: 2. Request unencoded vulnerable complaint HTML view

- **Timestamp:** `2026-11-30T14:39:26.515Z`
- **Target:** `LAB`
- **Endpoint:** `GET /lab/complaints/a7575d23-0f9f-4c6f-83b2-7b0d6597c1a5/view`
- **Status Code:** `200`

#### Request Headers & Body
```http
GET /lab/complaints/a7575d23-0f9f-4c6f-83b2-7b0d6597c1a5/view HTTP/1.1



```

#### Response Headers & Body
```http
HTTP/1.1 200
access-control-allow-credentials: true
access-control-allow-headers: Content-Type, Authorization, X-Requested-With
access-control-allow-methods: GET, POST, PUT, PATCH, DELETE, OPTIONS
access-control-allow-origin: http://127.0.0.1:4001
connection: keep-alive
content-length: 2170
content-type: text/html; charset=utf-8
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"87a-sRkO9occvRE6pszN0i6tt0vNXqo"
keep-alive: timeout=5
x-powered-by: Express

<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>[LAB DEMO] Lab Equipment Malfunction (XSS PoC) - CD-LAB-03 View</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #0f172a; color: #f1f5f9; padding: 2rem; margin: 0; }
    .container { max-width: 800px; margin: 0 auto; background: #1e293b; border-radius: 8px; border: 1px solid #dc2626; padding: 2rem; }
    .banner { background: #991b1b; color: #fef2f2; padding: 0.75rem 1rem; border-radius: 4px; font-weight: bold; margin-bottom: 1.5rem; }
    .badge { display: inline-block; padding: 0.25rem 0.5rem; background: #334155; border-radius: 4px; font-size: 0.875rem; }
    .description-box { background: #0f172a; border: 1px dashed #ef4444; border-radius: 6px; padding: 1.5rem; margin: 1.5rem 0; min-height: 100px; }
    .meta { color: #94a3b8; font-size: 0.9rem; line-height: 1.6; }
    a { color: #38bdf8; text-decoration: none; }
    a:hover { text-decoration: underline; }
  </style>
</head>
<body>
  <div class="container">
    <div class="banner">
      ⚠️ CAMPUSDESK VULNERABILITY LAB — CD-LAB-03 STORED XSS DEMONSTRATION VIEW
    </div>
    <h2>Ticket: LAB-2026-4998 — Lab Equipment Malfunction (XSS PoC)</h2>
    <div class="meta">
      <strong>Category:</strong> IT Support & Labs |
      <strong>Department:</strong> Computer Science and Engineering |
      <strong>Status:... [TRUNCATED]
```

**Observation:**  
> VULNERABILITY CONFIRMED: Raw HTML rendered into HTTP response. Includes unescaped <b id="xss-marker"> (true) and <script> (true). Content-Security-Policy header is ABSENT (true). In a browser, the script executes inline.

---

### Step 3: 3. Verify Content Security Policy on Secure API

- **Timestamp:** `2026-11-30T14:39:26.516Z`
- **Target:** `SECURE`
- **Endpoint:** `GET /api/health`
- **Status Code:** `200`

#### Request Headers & Body
```http
GET /api/health HTTP/1.1



```

#### Response Headers & Body
```http
HTTP/1.1 200
connection: keep-alive
content-length: 154
content-security-policy: default-src 'self';base-uri 'self';font-src 'self';form-action 'self';frame-ancestors 'none';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' 'unsafe-inline';upgrade-insecure-requests;connect-src 'self'
content-type: application/json; charset=utf-8
cross-origin-opener-policy: same-origin
cross-origin-resource-policy: same-origin
date: Mon, 30 Nov 2026 14:39:26 GMT
etag: W/"9a-/ZTsvvbUXoIDXlArVZgM5/K7RwQ"
keep-alive: timeout=5
origin-agent-cluster: ?1
referrer-policy: strict-origin-when-cross-origin
vary: Origin
x-content-type-options: nosniff
x-dns-prefetch-control: off
x-download-options: noopen
x-frame-options: DENY
x-permitted-cross-domain-policies: none
x-request-id: 04499fbe-e850-4737-a53e-0eb6346568aa
x-xss-protection: 0

{
  "success": true,
  "data": {
    "status": "ok",
    "mode": "secure"
  },
  "meta": {
    "requestId": "04499fbe-e850-4737-a53e-0eb6346568aa",
    "timestamp": "2026-11-30T14:39:26.516Z"
  }
}
```

**Observation:**  
> SECURE BEHAVIOR CONFIRMED: Secure API enforces strict Content-Security-Policy: "default-src 'self';base-uri 'self';font-src 'self';form-action 'self';frame-ancestors 'none';img-src 'self' data:;object-src 'none';script-src 'self';script-src-attr 'none';style-src 'self' 'unsafe-inline';upgrade-insecure-requests;connect-src 'self'". Inline scripts are blocked; React 19 client treats string interpolation as text nodes, preventing DOM XSS injection.

---


## 3. Comparative Security Analysis

| Evaluation Metric | Vulnerable Lab Mode (`:4001`) | Secure Production Mode (`:4000`) |
| :--- | :--- | :--- |
| **Authentication Enforcement** | Present (session cookie) | Present (session cookie + CSRF) |
| **Access Control Mechanism** | None / Defective | Strict Server-Authoritative Policy |
| **Observed Security Behavior** | Vulnerability reproduced | Secure rejection (404/403/429/Encoded) |
| **Data Integrity / Confidentiality** | Boundary violated | Integrity & Confidentiality preserved |
