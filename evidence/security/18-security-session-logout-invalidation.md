# Security Evidence: Server-Side Session Invalidation on Logout (AUTH-06, AUTH-07)

**Target:** `POST /api/auth/logout` followed by `GET /api/auth/session`  
**User:** `faculty1@campus.edu`  
**Timestamp:** 2026-11-30T13:32:56.853Z  

### Step 1: Explicit User Logout
```http
POST /api/auth/logout HTTP/1.1
Host: 127.0.0.1:4000
Cookie: campusdesk_session=[REDACTED_SESSION_TOKEN]
X-CSRF-Token: [REDACTED_HMAC_TOKEN]
Content-Type: application/json

{}

HTTP/1.1 200 OK
Set-Cookie: campusdesk_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax

{
  "success": true,
  "data": {
    "message": "Successfully logged out."
  },
  "meta": {
    "requestId": "aca47da7-75f8-4610-aa7a-94b30ee4fe8b",
    "timestamp": "2026-11-30T13:32:56.851Z"
  }
}
```

### Step 2: Subsequent Request Replaying Previous Session
```http
GET /api/auth/session HTTP/1.1
Host: 127.0.0.1:4000
Cookie: campusdesk_session=[PREVIOUSLY_LOGGED_OUT_TOKEN]

HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8

{
  "success": false,
  "error": {
    "code": "UNAUTHENTICATED",
    "message": "Authentication required."
  },
  "meta": {
    "requestId": "0b3e7f43-d1cc-4101-a814-22e28ae13525",
    "timestamp": "2026-11-30T13:32:56.852Z"
  }
}
```

### Defensive Result
The session record was atomically marked with `revoked_at = CURRENT_TIMESTAMP` in the SQLite database and the cookie was instructed to clear. Subsequent requests replaying the old token fail closed with **HTTP 401 Unauthorized** (`UNAUTHENTICATED`).
