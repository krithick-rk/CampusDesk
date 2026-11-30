import test, { describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../../apps/api/src/app.js';
import { openDatabase, runMigrations } from '../../apps/api/src/db/connection.js';
import { hashPassword } from '../../apps/api/src/utils/password.js';
import { createLabApp } from '../vulnerable/api/server.js';
import { loadLabConfig } from '../vulnerable/config/env.js';
import { openLabDatabase, migrateLabDatabase } from '../vulnerable/database/connection.js';
import { seedLabDatabase, LAB_FIXTURES } from '../vulnerable/seed/seed-lab.js';

describe('CampusDesk Phase 3: Isolated Vulnerability Lab Suite (LAB-01..09)', () => {
  let labServer: http.Server;
  let secureServer: http.Server;
  let labPort: number;
  let securePort: number;
  let labDb: any;
  let secureDb: any;

  before(async () => {
    // 1. Prepare and seed isolated lab database
    const labDbPath = 'data/campusdesk-lab.db';
    await seedLabDatabase(labDbPath, 'LabPassword123!');
    labDb = openLabDatabase(labDbPath);

    // 2. Prepare secure test database
    const secureDbPath = ':memory:';
    secureDb = openDatabase(secureDbPath);
    runMigrations(secureDb);

    // Seed minimal secure fixtures
    const pwdHash = await hashPassword('SecurePassword123!');
    const nowIso = new Date().toISOString();
    secureDb.exec(`
      INSERT INTO departments (id, code, name, is_active, created_at, updated_at)
      VALUES ('${LAB_FIXTURES.departments.cse}', 'CSE', 'Computer Science and Engineering', 1, '${nowIso}', '${nowIso}');
      INSERT INTO complaint_categories (id, name, is_active, created_at)
      VALUES ('${LAB_FIXTURES.categories.itSupport}', 'IT Support & Labs', 1, '${nowIso}');
      INSERT INTO users (id, email, password_hash, display_name, role, department_id, is_active, support_access_enabled, created_at, updated_at)
      VALUES
        ('${LAB_FIXTURES.users.student1}', 'student1@campus.edu', '${pwdHash}', 'Student One', 'student', '${LAB_FIXTURES.departments.cse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${LAB_FIXTURES.users.student2}', 'student2@campus.edu', '${pwdHash}', 'Student Two', 'student', '${LAB_FIXTURES.departments.cse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${LAB_FIXTURES.users.faculty1}', 'faculty1@campus.edu', '${pwdHash}', 'Dr. Priya Nair', 'faculty', '${LAB_FIXTURES.departments.cse}', 1, 0, '${nowIso}', '${nowIso}'),
        ('${LAB_FIXTURES.users.hodCse}', 'hod.cse@campus.edu', '${pwdHash}', 'Prof. Alan Turing', 'hod', '${LAB_FIXTURES.departments.cse}', 1, 0, '${nowIso}', '${nowIso}');
      INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, assigned_to, subject, description, priority, status, resolved_at, created_at, updated_at)
      VALUES
        ('${LAB_FIXTURES.complaints.student1Complaint}', 'CD-2026-0001', '${LAB_FIXTURES.users.student1}', '${LAB_FIXTURES.departments.cse}', '${LAB_FIXTURES.categories.itSupport}', NULL, 'Secure Lab Workstation', 'Secure test narrative', 'standard', 'submitted', NULL, '${nowIso}', '${nowIso}');
    `);

    // 3. Start Lab Server on loopback
    const { app: labApp } = createLabApp(labDb);
    labServer = http.createServer(labApp);
    await new Promise<void>((resolve) => {
      labServer.listen(0, '127.0.0.1', () => {
        labPort = (labServer.address() as any).port;
        resolve();
      });
    });

    // 4. Start Secure Server on loopback
    const { app: secureApp } = createApp({
      db: secureDb,
      allowedOrigins: ['http://127.0.0.1:5173'],
      isTls: false,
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
    labServer?.close();
    secureServer?.close();
    labDb?.close();
    secureDb?.close();
  });

  async function loginLab(email: string, password = 'LabPassword123!'): Promise<{ cookie: string; user: any; body: any; status: number }> {
    const res = await fetch(`http://127.0.0.1:${labPort}/lab/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json()) as any;
    const cookie = res.headers.get('set-cookie')?.split(';')[0] || '';
    return { cookie, user: body.user, body, status: res.status };
  }

  async function loginSecure(email: string, password = 'SecurePassword123!'): Promise<{ cookie: string; csrfToken: string }> {
    const res = await fetch(`http://127.0.0.1:${securePort}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json()) as any;
    const cookie = res.headers.get('set-cookie')?.split(';')[0] || '';
    return { cookie, csrfToken: body.csrfToken || '' };
  }

  // ===========================================================================
  // LAB-01: CD-LAB-01 Broken Object-Level Authorization (BOLA / IDOR)
  // ===========================================================================
  test('LAB-01: CD-LAB-01 BOLA/IDOR allows Student 2 to access Student 1 complaint in Lab vs 404 in Secure Mode', async () => {
    // 1. Log into Lab as Student 2
    const { cookie: student2LabCookie } = await loginLab('student2@campus.edu');
    assert.ok(student2LabCookie.includes('campusdesk_lab_session'));

    // 2. Fetch Student 1's complaint in Lab (Foreign resource access)
    const labRes = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}`, {
      headers: { Cookie: student2LabCookie },
    });
    assert.equal(labRes.status, 200, 'Lab must return 200 OK demonstrating BOLA vulnerability');
    const labData = (await labRes.json()) as any;
    assert.equal(labData.success, true);
    assert.equal(labData.complaint.id, LAB_FIXTURES.complaints.student1Complaint);
    assert.equal(labData.complaint.created_by, LAB_FIXTURES.users.student1);
    assert.ok(labData.vulnerability.includes('CD-LAB-01'));

    // 3. Compare with Secure Mode: Log into Secure as Student 2 and attempt same request
    const { cookie: student2SecureCookie } = await loginSecure('student2@campus.edu');
    const secureRes = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}`, {
      headers: { Cookie: student2SecureCookie },
    });
    assert.equal(secureRes.status, 404, 'Secure mode must enforce WHERE created_by = ? returning 404 NOT_FOUND');
  });

  // ===========================================================================
  // LAB-02: CD-LAB-02 Broken Function-Level Authorization (BFLA)
  // ===========================================================================
  test('LAB-02: CD-LAB-02 BFLA allows Student to assign ticket in Lab vs 403 in Secure Mode', async () => {
    // 1. Log into Lab as Student 1
    const { cookie: student1LabCookie } = await loginLab('student1@campus.edu');

    // 2. Perform privileged faculty assignment in Lab
    const labRes = await fetch(
      `http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.unassignedComplaint}/assign`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Cookie: student1LabCookie },
        body: JSON.stringify({ facultyId: LAB_FIXTURES.users.faculty1 }),
      },
    );
    assert.equal(labRes.status, 200, 'Lab must return 200 OK demonstrating BFLA lack of role check');
    const labData = (await labRes.json()) as any;
    assert.equal(labData.newStatus, 'assigned');
    assert.ok(labData.vulnerability.includes('CD-LAB-02'));

    // 3. Compare with Secure Mode: Student attempts assignment
    const { cookie: student1SecureCookie, csrfToken } = await loginSecure('student1@campus.edu');
    const secureRes = await fetch(
      `http://127.0.0.1:${securePort}/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}/assign`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Cookie: student1SecureCookie,
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ facultyId: LAB_FIXTURES.users.faculty1 }),
      },
    );
    assert.equal(secureRes.status, 403, 'Secure mode must reject non-HOD assignment with 403 FORBIDDEN');
  });

  // ===========================================================================
  // LAB-03: CD-LAB-03 Stored Cross-Site Scripting (Stored XSS)
  // ===========================================================================
  test('LAB-03: CD-LAB-03 Stored XSS renders unencoded DOM payload in Lab HTML view', async () => {
    const { cookie: studentLabCookie } = await loginLab('student1@campus.edu');
    const xssPayload = '<b id="xss-marker">ACTIVE_XSS_MARKER</b><script>window.__xss=true;</script>';

    // 1. Submit complaint with raw payload into Lab
    const intakeRes = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: studentLabCookie },
      body: JSON.stringify({
        departmentId: LAB_FIXTURES.departments.cse,
        categoryId: LAB_FIXTURES.categories.itSupport,
        subject: 'XSS Injection Test Ticket',
        description: xssPayload,
        priority: 'high',
      }),
    });
    assert.equal(intakeRes.status, 200);
    const intakeData = (await intakeRes.json()) as any;
    assert.ok(intakeData.complaintId);

    // 2. Fetch vulnerable HTML view in Lab
    const viewRes = await fetch(`http://127.0.0.1:${labPort}/lab/complaints/${intakeData.complaintId}/view`);
    assert.equal(viewRes.status, 200);
    const html = await viewRes.text();

    // Verify unencoded HTML presence in DOM output
    assert.ok(html.includes('<b id="xss-marker">ACTIVE_XSS_MARKER</b>'));
    assert.ok(html.includes('<script>window.__xss=true;</script>'));
    // Verify absence of restrictive CSP header on this specific lab view
    assert.equal(viewRes.headers.get('content-security-policy'), null);
  });

  // ===========================================================================
  // LAB-04: CD-LAB-04 SQL Injection (Read-Only Bounded Search)
  // ===========================================================================
  test('LAB-04: CD-LAB-04 SQLi boolean injection returns bounded matches in Lab vs literal in Secure Mode', async () => {
    const injectionPayload = "nonexistent' OR '1'='1";

    // 1. Execute SQLi search in Lab Mode
    const labRes = await fetch(
      `http://127.0.0.1:${labPort}/lab/api/complaints/search?q=${encodeURIComponent(injectionPayload)}`,
    );
    assert.equal(labRes.status, 200);
    const labData = (await labRes.json()) as any;
    assert.equal(labData.success, true);
    assert.ok(labData.count > 0, 'Boolean SQLi payload must match records');
    assert.ok(labData.count <= 5, 'Must respect safety hard ceiling of LIMIT 5');
    assert.ok(labData.vulnerability.includes('CD-LAB-04'));

    // Verify non-sensitive summary fields only (no users/passwords/sessions)
    for (const item of labData.items) {
      assert.ok(item.id);
      assert.ok(item.ticket_ref);
      assert.ok(item.subject);
      assert.ok(item.status);
      assert.equal(item.password_hash, undefined);
      assert.equal(item.token_hash, undefined);
    }

    // 2. Compare with Secure Mode: Parameterized LIKE ? ESCAPE '\'
    const { cookie: secureCookie } = await loginSecure('student1@campus.edu');
    const secureRes = await fetch(
      `http://127.0.0.1:${securePort}/api/complaints?q=${encodeURIComponent(injectionPayload)}`,
      { headers: { Cookie: secureCookie } },
    );
    assert.equal(secureRes.status, 200);
    const secureData = (await secureRes.json()) as any;
    const items = secureData.data?.items || secureData.items || [];
    assert.equal(items.length, 0, 'Secure mode treats injection string literally and returns 0 rows');
  });

  // ===========================================================================
  // LAB-05: CD-LAB-05 Authentication Abuse & User Enumeration
  // ===========================================================================
  test('LAB-05: CD-LAB-05 leaks user existence via error messages and permits rapid unthrottled logins', async () => {
    // 1. Test unknown user -> "User not found"
    const unknownRes = await loginLab('unknown-user-999@campus.edu', 'WrongPass!');
    assert.equal(unknownRes.status, 401);
    assert.equal(unknownRes.body.error, 'User not found');

    // 2. Test existing user with wrong password -> "Wrong password"
    const existingRes = await loginLab('student1@campus.edu', 'WrongPass!');
    assert.equal(existingRes.status, 401);
    assert.equal(existingRes.body.error, 'Wrong password');

    // Verify observable divergence
    assert.notEqual(unknownRes.body.error, existingRes.body.error);

    // 3. Test rapid 6x burst probe without rate limiting (no 429)
    for (let i = 0; i < 6; i++) {
      const burstRes = await loginLab('student1@campus.edu', `BadPass${i}!`);
      assert.notEqual(burstRes.status, 429, 'Lab Mode must not enforce rate limiting');
      assert.equal(burstRes.status, 401);
    }
  });

  // ===========================================================================
  // LAB-06: Lab Routes Disabled in Secure Mode
  // ===========================================================================
  test('LAB-06: Secure application returns 404 for all /lab/* routes', async () => {
    const res1 = await fetch(`http://127.0.0.1:${securePort}/lab`);
    assert.equal(res1.status, 404);

    const res2 = await fetch(`http://127.0.0.1:${securePort}/lab/api/complaints`);
    assert.equal(res2.status, 404);

    const res3 = await fetch(`http://127.0.0.1:${securePort}/lab/complaints/1/view`);
    assert.equal(res3.status, 404);
  });

  // ===========================================================================
  // LAB-07 & LAB-08: Startup Gate Invariants
  // ===========================================================================
  test('LAB-07 & LAB-08: Fail-closed configuration gates enforce HOST loopback and NODE_ENV allowlist', () => {
    // Non-loopback HOST rejected
    assert.throws(() => {
      loadLabConfig({
        HOST: '0.0.0.0',
        CAMPUSDESK_LAB_MODE: 'true',
        NODE_ENV: 'development',
      });
    }, /Refusing startup: HOST must be exactly "127.0.0.1"/);

    // Missing CAMPUSDESK_LAB_MODE rejected
    assert.throws(() => {
      loadLabConfig({
        HOST: '127.0.0.1',
        CAMPUSDESK_LAB_MODE: 'false',
        NODE_ENV: 'development',
      });
    }, /CAMPUSDESK_LAB_MODE must be explicitly set to "true"/);

    // Production NODE_ENV rejected
    assert.throws(() => {
      loadLabConfig({
        HOST: '127.0.0.1',
        CAMPUSDESK_LAB_MODE: 'true',
        NODE_ENV: 'production',
      });
    }, /NODE_ENV must be "development" or "test"/);
  });

  // ===========================================================================
  // LAB-09: Database, Cookie, and Session Isolation
  // ===========================================================================
  test('LAB-09: Complete session and cookie isolation between Secure and Lab environments', async () => {
    const { cookie: labCookie } = await loginLab('student1@campus.edu');
    assert.ok(labCookie.includes('campusdesk_lab_session'));

    // Attempt to access secure endpoint with lab cookie
    const crossReq1 = await fetch(`http://127.0.0.1:${securePort}/api/me`, {
      headers: { Cookie: labCookie },
    });
    assert.equal(crossReq1.status, 401, 'Secure application must reject lab session cookie');

    // Attempt to access lab endpoint with secure cookie
    const { cookie: secureCookie } = await loginSecure('student1@campus.edu');
    assert.ok(secureCookie.includes('campusdesk_session'));

    const crossReq2 = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}`, {
      headers: { Cookie: secureCookie },
    });
    assert.equal(crossReq2.status, 401, 'Lab application must reject secure session cookie');
  });
});
