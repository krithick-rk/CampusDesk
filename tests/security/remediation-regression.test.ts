import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../apps/api/src/app.js';
import { openDatabase, runMigrations } from '../../apps/api/src/db/connection.js';
import { hashPassword } from '../../apps/api/src/utils/password.js';
import { LoginRateLimiter } from '../../apps/api/src/middleware/rateLimit.js';
import { createLabApp } from '../../lab/vulnerable/api/server.js';
import { openLabDatabase } from '../../lab/vulnerable/database/connection.js';
import { LAB_FIXTURES } from '../../lab/vulnerable/seed/seed-lab.js';
import { resetLabDatabase } from '../../lab/vulnerable/seed/reset-lab.js';

describe('Phase 5: Security Remediation & Attack-Reproduction Regression Suite', () => {
  let secureServer: http.Server;
  let labServer: http.Server;
  let securePort: number;
  let labPort: number;
  let secureDb: any;
  let labDb: any;
  let currentNowMs = Date.UTC(2026, 10, 30, 12, 0, 0);

  const IDS = {
    deptCse: 'c1c2c3c4-1111-4111-8111-000000000001',
    deptEce: 'c1c2c3c4-1111-4111-8111-000000000002',
    catIt: 'e1e2e3e4-1111-4111-8111-000000000001',
    student1: '11111111-1111-4111-8111-000000000001',
    student2: '22222222-2222-4222-8222-000000000002',
    facultyCse: 'd1d2d3d4-3333-4333-8333-000000000001',
    facultyEce: 'd1d2d3d4-3333-4333-8333-000000000002',
    hodCse: 'a1a2a3a4-4444-4444-8444-000000000001',
    hodEce: 'a1a2a3a4-4444-4444-8444-000000000002',
    admin: 'f1f2f3f4-5555-4555-8555-000000000001',
    suspended: '99999999-9999-4999-8999-000000000009',
    compS1: '11111111-1111-4111-8111-000000000001',
    compS1Unassigned: '11111111-1111-4111-8111-000000000003',
    compEce: '11111111-1111-4111-8111-000000000002',
  };

  before(async () => {
    process.env.CAMPUSDESK_LAB_MODE = 'true';
    process.env.NODE_ENV = 'test';
    process.env.HOST = '127.0.0.1';

    await resetLabDatabase('data/campusdesk-lab.db');
    labDb = openLabDatabase('data/campusdesk-lab.db');
    const { app: labApp } = createLabApp(labDb);
    labServer = http.createServer(labApp);
    await new Promise<void>((resolve) => {
      labServer.listen(0, '127.0.0.1', () => {
        labPort = (labServer.address() as any).port;
        resolve();
      });
    });

    secureDb = openDatabase(':memory:');
    runMigrations(secureDb);
    const pwdHash = await hashPassword('SecurePassword123!');
    const nowIso = new Date(currentNowMs).toISOString();

    secureDb.exec(`
      INSERT INTO departments (id, code, name, is_active, created_at, updated_at) VALUES
        ('${IDS.deptCse}', 'CSE', 'Computer Science and Engineering', 1, '${nowIso}', '${nowIso}'),
        ('${IDS.deptEce}', 'ECE', 'Electronics and Communication', 1, '${nowIso}', '${nowIso}');
      INSERT INTO complaint_categories (id, name, is_active, created_at) VALUES
        ('${IDS.catIt}', 'IT Support & Labs', 1, '${nowIso}');
      INSERT INTO users (id, email, password_hash, display_name, role, department_id, is_active, support_access_enabled, created_at, updated_at) VALUES
        ('${IDS.student1}', 'student1@campus.edu', '${pwdHash}', 'Student One', 'student', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.student2}', 'student2@campus.edu', '${pwdHash}', 'Student Two', 'student', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.facultyCse}', 'faculty1@campus.edu', '${pwdHash}', 'Dr. Priya Nair', 'faculty', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.facultyEce}', 'faculty.ece@campus.edu', '${pwdHash}', 'Dr. Vikram Rao', 'faculty', '${IDS.deptEce}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.hodCse}', 'hod.cse@campus.edu', '${pwdHash}', 'Prof. Alan Turing', 'hod', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.hodEce}', 'hod.ece@campus.edu', '${pwdHash}', 'Prof. Grace Hopper', 'hod', '${IDS.deptEce}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.admin}', 'admin@campus.edu', '${pwdHash}', 'System Admin', 'admin', NULL, 1, 0, '${nowIso}', '${nowIso}'),
        ('${IDS.suspended}', 'suspended@campus.edu', '${pwdHash}', 'Suspended User', 'student', '${IDS.deptCse}', 0, 0, '${nowIso}', '${nowIso}');
      INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, assigned_to, subject, description, priority, status, resolved_at, created_at, updated_at) VALUES
        ('${IDS.compS1}', 'CD-2026-0001', '${IDS.student1}', '${IDS.deptCse}', '${IDS.catIt}', NULL, 'Workstation keyboard malfunctioning in Lab 3', 'Private student 1 grievance narrative', 'standard', 'submitted', NULL, '${nowIso}', '${nowIso}'),
        ('${IDS.compEce}', 'CD-2026-0002', '${IDS.student2}', '${IDS.deptEce}', '${IDS.catIt}', NULL, 'ECE Oscilloscope Calibration Error', 'Private ECE grievance narrative', 'high', 'submitted', NULL, '${nowIso}', '${nowIso}'),
        ('${IDS.compS1Unassigned}', 'CD-2026-0003', '${IDS.student1}', '${IDS.deptCse}', '${IDS.catIt}', NULL, 'CSE Unassigned Workstation', 'Unassigned ticket narrative', 'high', 'submitted', NULL, '${nowIso}', '${nowIso}');
    `);

    const rateLimiter = new LoginRateLimiter({
      windowMs: 60_000,
      maxEmailIpFailures: 5,
      maxIpAttempts: 50,
    });

    const { app: secureApp } = createApp({
      db: secureDb,
      allowedOrigins: ['http://127.0.0.1:5173'],
      isTls: false,
      now: () => currentNowMs,
      rateLimiter,
    });
    secureServer = http.createServer(secureApp);
    await new Promise<void>((resolve) => {
      secureServer.listen(0, '127.0.0.1', () => {
        securePort = (secureServer.address() as any).port;
        resolve();
      });
    });
  });

  after(() => {
    secureServer?.close();
    labServer?.close();
    secureDb?.close();
    labDb?.close();
  });

  async function loginSecure(email: string, password = 'SecurePassword123!') {
    const res = await fetch(`http://127.0.0.1:${securePort}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json()) as any;
    const setCookie = res.headers.get('set-cookie') || '';
    const cookie = setCookie.split(';')[0] || '';
    return { status: res.status, body, cookie, setCookie, csrfToken: body?.data?.csrfToken || '' };
  }

  async function loginLab(email: string, password = 'LabPassword123!') {
    const res = await fetch(`http://127.0.0.1:${labPort}/lab/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json()) as any;
    const setCookie = res.headers.get('set-cookie') || '';
    const cookie = setCookie.split(';')[0] || '';
    return { status: res.status, body, cookie, setCookie };
  }

  test('REM-01 (CD-LAB-01): Enforces object-level authorization in Secure API while Lab reproduces BOLA', async () => {
    const s1 = await loginSecure('student1@campus.edu');
    const s2 = await loginSecure('student2@campus.edu');
    const facCse = await loginSecure('faculty1@campus.edu');
    const hodCse = await loginSecure('hod.cse@campus.edu');
    const hodEce = await loginSecure('hod.ece@campus.edu');
    const admin = await loginSecure('admin@campus.edu');

    // Student 1 accesses own complaint -> 200 OK
    const ownRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: s1.cookie },
    });
    assert.equal(ownRes.status, 200);
    const ownBody = (await ownRes.json()) as any;
    assert.equal(ownBody.data.id, IDS.compS1);

    // Student 2 accesses Student 1's complaint -> 404, zero data disclosure
    const s2Res = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: s2.cookie },
    });
    assert.equal(s2Res.status, 404);
    const s2Body = await s2Res.text();
    assert.equal(s2Body.includes('Private student 1 grievance'), false);
    assert.equal(s2Body.includes('CD-2026-0001'), false);

    // Unassigned Faculty accesses Student 1's complaint -> 404
    const facRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: facCse.cookie },
    });
    assert.equal(facRes.status, 404);

    // Cross-department HOD (ECE) accesses CSE complaint -> 404
    const hodEceRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: hodEce.cookie },
    });
    assert.equal(hodEceRes.status, 404);

    // Same-department HOD (CSE) accesses CSE complaint -> 200
    const hodCseRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: hodCse.cookie },
    });
    assert.equal(hodCseRes.status, 200);

    // Admin routine complaint access -> 403 FORBIDDEN (must use audited support-access endpoint)
    const adminRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
      headers: { Cookie: admin.cookie },
    });
    assert.equal(adminRes.status, 403);

    // Vulnerable Lab still reproduces CD-LAB-01 for academic demonstration
    const s2Lab = await loginLab('student2@campus.edu');
    const labRes = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}`, {
      headers: { Cookie: s2Lab.cookie },
    });
    assert.equal(labRes.status, 200);
  });

  test('REM-02 (CD-LAB-02): Enforces function-level authorization on assignment & keeps DB unchanged on denial', async () => {
    const s1 = await loginSecure('student1@campus.edu');
    const facCse = await loginSecure('faculty1@campus.edu');
    const hodEce = await loginSecure('hod.ece@campus.edu');
    const hodCse = await loginSecure('hod.cse@campus.edu');

    // Student attempts assignment -> 403 FORBIDDEN
    const s1Assign = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s1.cookie, 'x-csrf-token': s1.csrfToken },
      body: JSON.stringify({ facultyId: IDS.facultyCse }),
    });
    assert.equal(s1Assign.status, 403);

    // Faculty attempts assignment -> 403 FORBIDDEN
    const facAssign = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: facCse.cookie, 'x-csrf-token': facCse.csrfToken },
      body: JSON.stringify({ facultyId: IDS.facultyCse }),
    });
    assert.equal(facAssign.status, 403);

    // Cross-department HOD (ECE) attempts assignment on CSE ticket -> 404 NOT_FOUND
    const hodEceAssign = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hodEce.cookie, 'x-csrf-token': hodEce.csrfToken },
      body: JSON.stringify({ facultyId: IDS.facultyEce }),
    });
    assert.equal(hodEceAssign.status, 404);

    // Verify DB remains unchanged after rejected requests
    const preRow = secureDb.prepare('SELECT status, assigned_to FROM complaints WHERE id = ?').get(IDS.compS1Unassigned);
    assert.equal(preRow.status, 'submitted');
    assert.equal(preRow.assigned_to, null);

    // Invalid faculty ID -> 404 NOT_FOUND
    const badFacAssign = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hodCse.cookie, 'x-csrf-token': hodCse.csrfToken },
      body: JSON.stringify({ facultyId: '00000000-0000-4000-8000-000000000099' }),
    });
    assert.equal(badFacAssign.status, 404);

    // Authorized CSE HOD assigns CSE Faculty -> 200 OK
    const validAssign = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: hodCse.cookie, 'x-csrf-token': hodCse.csrfToken },
      body: JSON.stringify({ facultyId: IDS.facultyCse }),
    });
    assert.equal(validAssign.status, 200);
    const postRow = secureDb.prepare('SELECT status, assigned_to FROM complaints WHERE id = ?').get(IDS.compS1Unassigned);
    assert.equal(postRow.status, 'assigned');
    assert.equal(postRow.assigned_to, IDS.facultyCse);

    // Now assigned Faculty CAN access the assigned complaint (200 OK)
    const facViewAssigned = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1Unassigned}`, {
      headers: { Cookie: facCse.cookie },
    });
    assert.equal(facViewAssigned.status, 200);
  });

  test('REM-03 (CD-LAB-03): Stores XSS payload as plain text data and enforces strict CSP', async () => {
    const s1 = await loginSecure('student1@campus.edu');
    const xssPayload = '<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>';

    const createRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: s1.cookie, 'x-csrf-token': s1.csrfToken },
      body: JSON.stringify({
        departmentId: IDS.deptCse,
        categoryId: IDS.catIt,
        subject: 'XSS Regression Test Ticket',
        description: xssPayload,
        priority: 'standard',
      }),
    });
    assert.equal(createRes.status, 201);
    const created = (await createRes.json()) as any;
    const detailRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${created.data.id}`, {
      headers: { Cookie: s1.cookie },
    });
    assert.equal(detailRes.status, 200);
    const detail = (await detailRes.json()) as any;
    assert.equal(detail.data.description, xssPayload);

    // Verify API returns JSON (never text/html) and enforces strict CSP
    const csp = detailRes.headers.get('content-security-policy') || '';
    assert.ok(csp.includes("default-src 'self'"));
    assert.ok(csp.includes("script-src 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.equal(detailRes.headers.get('x-content-type-options'), 'nosniff');
  });

  test('REM-04 (CD-LAB-04): Treats SQLi boolean payload and LIKE metacharacters as literal search text', async () => {
    const s1 = await loginSecure('student1@campus.edu');
    const sqliPayload = "NoSuchKeyword12345' OR '1'='1";

    // Unauthenticated search -> 401
    const unauthRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints?q=Workstation`);
    assert.equal(unauthRes.status, 401);

    // SQLi payload -> 200 with 0 matching items
    const sqliRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints?q=${encodeURIComponent(sqliPayload)}`, {
      headers: { Cookie: s1.cookie },
    });
    assert.equal(sqliRes.status, 200);
    const sqliBody = (await sqliRes.json()) as any;
    assert.equal(sqliBody.data.items.length, 0);

    // Wildcard metacharacter '%' -> literal match (0 items, does not match all)
    const pctRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints?q=${encodeURIComponent('%')}`, {
      headers: { Cookie: s1.cookie },
    });
    assert.equal(pctRes.status, 200);
    const pctBody = (await pctRes.json()) as any;
    assert.equal(pctBody.data.items.length, 0);

    // Ordinary search works for own complaints only
    const normRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints?q=Workstation`, {
      headers: { Cookie: s1.cookie },
    });
    assert.equal(normRes.status, 200);
    const normBody = (await normRes.json()) as any;
    assert.ok(normBody.data.items.length >= 1);

    // Vulnerable Lab still reproduces CD-LAB-04
    const labSqliRes = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/search?q=${encodeURIComponent(sqliPayload)}`);
    assert.equal(labSqliRes.status, 200);
    const labSqliBody = (await labSqliRes.json()) as any;
    assert.ok(labSqliBody.count >= 4);
  });

  test('REM-05 (CD-LAB-05): Uniform auth failure, rate limiting, window reset, and session security', async () => {
    const unknown = await loginSecure('unknown.user@campus.edu', 'WrongPassword123!');
    const existingWrong = await loginSecure('student1@campus.edu', 'WrongPassword123!');
    const suspended = await loginSecure('suspended@campus.edu', 'SecurePassword123!');

    // Identical 401 status and message across nonexistent, wrong password, and suspended account
    assert.equal(unknown.status, 401);
    assert.equal(existingWrong.status, 401);
    assert.equal(suspended.status, 401);
    assert.equal(unknown.body.error.message, 'Invalid email or password.');
    assert.equal(existingWrong.body.error.message, 'Invalid email or password.');
    assert.equal(suspended.body.error.message, 'Invalid email or password.');

    // Bounded 6 rapid failed attempts for student2@campus.edu -> 5 failures then 429
    const statuses: number[] = [];
    for (let i = 0; i < 6; i++) {
      const res = await loginSecure('student2@campus.edu', `WrongPass_${i}`);
      statuses.push(res.status);
    }
    assert.deepEqual(statuses, [401, 401, 401, 401, 401, 429]);

    // Advance simulated clock past 60s window -> legitimate login succeeds
    currentNowMs += 61_000;
    const valid = await loginSecure('student2@campus.edu', 'SecurePassword123!');
    assert.equal(valid.status, 200);
    assert.ok(valid.setCookie.includes('HttpOnly'));
    assert.ok(valid.setCookie.includes('SameSite=Strict'));
    assert.ok(valid.setCookie.includes('Path=/'));

    // Logout invalidates session
    const logoutRes = await fetch(`http://127.0.0.1:${securePort}/api/auth/logout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: valid.cookie,
        'x-csrf-token': valid.csrfToken,
      },
      body: JSON.stringify({}),
    });
    assert.equal(logoutRes.status, 200);

    const afterLogout = await fetch(`http://127.0.0.1:${securePort}/api/me`, {
      headers: { Cookie: valid.cookie },
    });
    assert.equal(afterLogout.status, 401);

    // Lab isolation: secure API returns 404 for /lab/* routes
    const labOnSecure = await fetch(`http://127.0.0.1:${securePort}/lab/api/complaints/${IDS.compS1}`);
    assert.equal(labOnSecure.status, 404);
  });
});
