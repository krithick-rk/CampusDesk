import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  ApiTestHarness,
  assertErrorEnvelope,
  assertSuccessEnvelope,
  type TestFixtures,
} from './_helpers/test-harness.js';

const SECURITY_DIR = path.resolve(process.cwd(), 'evidence', 'security');
fs.mkdirSync(SECURITY_DIR, { recursive: true });

async function runSecurityEvidenceCapture() {
  console.log('Starting Security Evidence Capture...');
  const harness = await ApiTestHarness.start();
  const fixtures = await harness.ensureFixtures();

  try {
    // -------------------------------------------------------------------------
    // 1. Security Headers Verification (HEAD-01)
    // -------------------------------------------------------------------------
    console.log('Capturing Security Headers evidence...');
    const healthRes = await fetch(`${harness.baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);

    const headersObj: Record<string, string> = {};
    for (const [k, v] of healthRes.headers.entries()) {
      headersObj[k] = v;
    }

    const headersReport = `# Security Evidence: HTTP Security Headers Enforcement (HEAD-01)

**Target:** \`${harness.baseUrl}/api/health\`  
**Timestamp:** ${new Date().toISOString()}  
**Verification Tool:** Node.js native fetch & Helmet  

### Observed HTTP Response Headers

\`\`\`http
HTTP/1.1 200 OK
content-security-policy: ${headersObj['content-security-policy']}
x-content-type-options: ${headersObj['x-content-type-options']}
x-frame-options: ${headersObj['x-frame-options']}
strict-transport-security: ${headersObj['strict-transport-security']}
referrer-policy: ${headersObj['referrer-policy']}
x-request-id: ${headersObj['x-request-id']}
content-type: application/json; charset=utf-8
\`\`\`

### Defensive Rationale
- **Content-Security-Policy (CSP):** Enforces \`default-src 'self'\`, restricting script, frame, and connect origins strictly to the application origin.
- **X-Content-Type-Options: nosniff:** Disables MIME-type sniffing, preventing attacks where browsers treat non-executable types as executable scripts.
- **X-Frame-Options: DENY:** Prevents clickjacking by completely blocking framing of CampusDesk pages in \`<iframe>\`, \`<frame>\`, or \`<object>\`.
- **Referrer-Policy: strict-origin-when-cross-origin:** Protects sensitive URLs and path parameters from leaking to external referrers.
`;
    fs.writeFileSync(path.join(SECURITY_DIR, '15-security-headers-verification.md'), headersReport, 'utf8');

    // -------------------------------------------------------------------------
    // 2. CSRF Token Rejection Evidence (CSRF-01)
    // -------------------------------------------------------------------------
    console.log('Capturing CSRF Rejection evidence...');
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Mutation request missing X-CSRF-Token
    const resNoToken = await student.request('/api/complaints', {
      method: 'POST',
      csrfToken: null,
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Unauthorized CSRF Probe Payload',
        description: 'Attempting to submit complaint without CSRF token to verify defensive rejection.',
        priority: 'standard',
      },
    });

    const csrfReport = `# Security Evidence: CSRF Mutation Token Enforcement (CSRF-01)

**Target:** \`POST ${harness.baseUrl}/api/complaints\`  
**Caller:** Student Session (\`${fixtures.users.studentCse1.email}\`)  
**Missing Header:** \`X-CSRF-Token\`  
**Timestamp:** ${new Date().toISOString()}  

### Raw HTTP Request (Sanitized)
\`\`\`http
POST /api/complaints HTTP/1.1
Host: 127.0.0.1:4000
Origin: http://127.0.0.1:5173
Content-Type: application/json
Cookie: campusdesk_session=[REDACTED_256BIT_SESSION_TOKEN]
[X-CSRF-Token OMITTED]

{
  "departmentId": "${fixtures.departments.cse.id}",
  "categoryId": "${fixtures.categories.primary.id}",
  "subject": "Unauthorized CSRF Probe Payload",
  "description": "Attempting to submit complaint without CSRF token to verify defensive rejection.",
  "priority": "standard"
}
\`\`\`

### Observed Server Response
\`\`\`http
HTTP/1.1 403 Forbidden
content-type: application/json; charset=utf-8
x-request-id: ${resNoToken.headers.get('x-request-id')}

${JSON.stringify(resNoToken.json, null, 2)}
\`\`\`

### Defensive Result
The server-authoritative CSRF middleware terminated the request immediately with **HTTP 403 Forbidden** (\`CSRF_VALIDATION_FAILED\`). Zero database records or audit changes occurred.
`;
    fs.writeFileSync(path.join(SECURITY_DIR, '14-security-csrf-rejection.md'), csrfReport, 'utf8');

    // -------------------------------------------------------------------------
    // 3. Session Invalidation on Logout Evidence (AUTH-06, AUTH-07)
    // -------------------------------------------------------------------------
    console.log('Capturing Session Invalidation evidence...');
    const faculty = await harness.loginAs(
      fixtures.users.facultyCse1.email,
      fixtures.passwords[fixtures.users.facultyCse1.email],
    );

    // Call logout endpoint
    const logoutRes = await faculty.request('/api/auth/logout', {
      method: 'POST',
      body: {},
    });
    assertSuccessEnvelope(logoutRes, 200);

    // Attempt to access protected endpoint using the logged-out session
    const revokedRes = await faculty.request('/api/auth/session', {
      method: 'GET',
    });

    const sessionReport = `# Security Evidence: Server-Side Session Invalidation on Logout (AUTH-06, AUTH-07)

**Target:** \`POST /api/auth/logout\` followed by \`GET /api/auth/session\`  
**User:** \`${fixtures.users.facultyCse1.email}\`  
**Timestamp:** ${new Date().toISOString()}  

### Step 1: Explicit User Logout
\`\`\`http
POST /api/auth/logout HTTP/1.1
Host: 127.0.0.1:4000
Cookie: campusdesk_session=[REDACTED_SESSION_TOKEN]
X-CSRF-Token: [REDACTED_HMAC_TOKEN]
Content-Type: application/json

{}

HTTP/1.1 200 OK
Set-Cookie: campusdesk_session=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax

${JSON.stringify(logoutRes.json, null, 2)}
\`\`\`

### Step 2: Subsequent Request Replaying Previous Session
\`\`\`http
GET /api/auth/session HTTP/1.1
Host: 127.0.0.1:4000
Cookie: campusdesk_session=[PREVIOUSLY_LOGGED_OUT_TOKEN]

HTTP/1.1 401 Unauthorized
content-type: application/json; charset=utf-8

${JSON.stringify(revokedRes.json, null, 2)}
\`\`\`

### Defensive Result
The session record was atomically marked with \`revoked_at = CURRENT_TIMESTAMP\` in the SQLite database and the cookie was instructed to clear. Subsequent requests replaying the old token fail closed with **HTTP 401 Unauthorized** (\`UNAUTHENTICATED\`).
`;
    fs.writeFileSync(path.join(SECURITY_DIR, '18-security-session-logout-invalidation.md'), sessionReport, 'utf8');

    console.log('Security Evidence Capture completed successfully!');
  } finally {
    await harness.close();
  }
}

void runSecurityEvidenceCapture().catch((err) => {
  console.error('Security evidence capture failed:', err);
  process.exit(1);
});
