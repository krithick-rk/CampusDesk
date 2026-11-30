# Security Evidence: CSRF Mutation Token Enforcement (CSRF-01)

**Target:** `POST http://127.0.0.1:17531/api/complaints`  
**Caller:** Student Session (`student1@campus.edu`)  
**Missing Header:** `X-CSRF-Token`  
**Timestamp:** 2026-11-30T13:32:56.808Z  

### Raw HTTP Request (Sanitized)
```http
POST /api/complaints HTTP/1.1
Host: 127.0.0.1:4000
Origin: http://127.0.0.1:5173
Content-Type: application/json
Cookie: campusdesk_session=[REDACTED_256BIT_SESSION_TOKEN]
[X-CSRF-Token OMITTED]

{
  "departmentId": "a1b2c3d4-1111-4111-8111-000000000001",
  "categoryId": "b1b2c3d4-2222-4222-8222-000000000002",
  "subject": "Unauthorized CSRF Probe Payload",
  "description": "Attempting to submit complaint without CSRF token to verify defensive rejection.",
  "priority": "standard"
}
```

### Observed Server Response
```http
HTTP/1.1 403 Forbidden
content-type: application/json; charset=utf-8
x-request-id: 2e8cba80-cae7-4b17-b8a5-fc5ee88abebb

{
  "success": false,
  "error": {
    "code": "CSRF_VALIDATION_FAILED",
    "message": "Invalid or missing CSRF token."
  },
  "meta": {
    "requestId": "2e8cba80-cae7-4b17-b8a5-fc5ee88abebb",
    "timestamp": "2026-11-30T13:32:56.808Z"
  }
}
```

### Defensive Result
The server-authoritative CSRF middleware terminated the request immediately with **HTTP 403 Forbidden** (`CSRF_VALIDATION_FAILED`). Zero database records or audit changes occurred.
