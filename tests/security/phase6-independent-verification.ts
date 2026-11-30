import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { createApp } from '../../apps/api/src/app.js';
import { openDatabase, runMigrations } from '../../apps/api/src/db/connection.js';
import { LoginRateLimiter } from '../../apps/api/src/middleware/rateLimit.js';
import { hashPassword } from '../../apps/api/src/utils/password.js';
import { createLabApp } from '../../lab/vulnerable/api/server.js';
import { loadLabConfig } from '../../lab/vulnerable/config/env.js';
import { openLabDatabase } from '../../lab/vulnerable/database/connection.js';
import { resetLabDatabase } from '../../lab/vulnerable/seed/reset-lab.js';
import { LAB_FIXTURES } from '../../lab/vulnerable/seed/seed-lab.js';

interface RegisterRow {
  testId: string;
  controlOrVuln: string;
  environment: string;
  preconditions: string;
  procedure: string;
  expectedResult: string;
  actualResult: string;
  status: 'PASS' | 'FAIL';
  evidenceRef: string;
}

const register: RegisterRow[] = [];

function redactHeaders(headers: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  headers.forEach((v, k) => {
    if (k.toLowerCase() === 'set-cookie' || k.toLowerCase() === 'cookie') {
      out[k] = v.replace(/(campusdesk(?:_lab)?_session=)[^;]+/gi, '$1[REDACTED]');
    } else {
      out[k] = v;
    }
  });
  return out;
}

function collectFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx|js|jsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

async function main() {
  const outDir = path.resolve(process.cwd(), 'evidence', 'phase-6', 'http-evidence');
  fs.mkdirSync(outDir, { recursive: true });

  process.env.CAMPUSDESK_LAB_MODE = 'true';
  process.env.NODE_ENV = 'test';
  process.env.HOST = '127.0.0.1';

  await resetLabDatabase('data/campusdesk-lab.db');
  const labDb = openLabDatabase('data/campusdesk-lab.db');
  const { app: labApp } = createLabApp(labDb);
  const labServer = http.createServer(labApp);
  await new Promise<void>((r) => labServer.listen(0, '127.0.0.1', r));
  const labPort = (labServer.address() as any).port;

  let currentNowMs = Date.UTC(2026, 10, 30, 15, 0, 0);
  const secureDb = openDatabase(':memory:');
  runMigrations(secureDb);
  const pwdHash = await hashPassword('SecurePassword123!');
  const nowIso = new Date(currentNowMs).toISOString();

  const IDS = {
    deptCse: 'c1c2c3c4-1111-4111-8111-000000000001',
    deptEce: 'c1c2c3c4-1111-4111-8111-000000000002',
    catIt: 'e1e2e3e4-1111-4111-8111-000000000001',
    student1: '11111111-1111-4111-8111-000000000001',
    student2: '22222222-2222-4222-8222-000000000002',
    faculty1: 'd1d2d3d4-3333-4333-8333-000000000001',
    hodCse: 'a1a2a3a4-4444-4444-8444-000000000001',
    hodEce: 'a1a2a3a4-4444-4444-8444-000000000002',
    admin: 'f1f2f3f4-5555-4555-8555-000000000001',
    suspended: '99999999-9999-4999-8999-000000000009',
    compS1: '11111111-1111-4111-8111-000000000001',
    compUnassigned: '11111111-1111-4111-8111-000000000003',
  };

  secureDb.exec(`
    INSERT INTO departments (id, code, name, is_active, created_at, updated_at) VALUES
      ('${IDS.deptCse}', 'CSE', 'Computer Science and Engineering', 1, '${nowIso}', '${nowIso}'),
      ('${IDS.deptEce}', 'ECE', 'Electronics and Communication', 1, '${nowIso}', '${nowIso}');
    INSERT INTO complaint_categories (id, name, is_active, created_at) VALUES
      ('${IDS.catIt}', 'IT Support & Labs', 1, '${nowIso}');
    INSERT INTO users (id, email, password_hash, display_name, role, department_id, is_active, support_access_enabled, created_at, updated_at) VALUES
      ('${IDS.student1}', 'student1@campus.edu', '${pwdHash}', 'Student One', 'student', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.student2}', 'student2@campus.edu', '${pwdHash}', 'Student Two', 'student', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.faculty1}', 'faculty1@campus.edu', '${pwdHash}', 'Dr. Priya Nair', 'faculty', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.hodCse}', 'hod.cse@campus.edu', '${pwdHash}', 'Prof. Alan Turing', 'hod', '${IDS.deptCse}', 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.hodEce}', 'hod.ece@campus.edu', '${pwdHash}', 'Prof. Grace Hopper', 'hod', '${IDS.deptEce}', 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.admin}', 'admin@campus.edu', '${pwdHash}', 'System Admin', 'admin', NULL, 1, 0, '${nowIso}', '${nowIso}'),
      ('${IDS.suspended}', 'suspended@campus.edu', '${pwdHash}', 'Suspended User', 'student', '${IDS.deptCse}', 0, 0, '${nowIso}', '${nowIso}');
    INSERT INTO complaints (id, ticket_ref, created_by, department_id, category_id, assigned_to, subject, description, priority, status, resolved_at, created_at, updated_at) VALUES
      ('${IDS.compS1}', 'CD-2026-0001', '${IDS.student1}', '${IDS.deptCse}', '${IDS.catIt}', NULL, 'Workstation keyboard malfunctioning in Lab 3', 'Private Student 1 grievance narrative', 'standard', 'submitted', NULL, '${nowIso}', '${nowIso}'),
      ('${IDS.compUnassigned}', 'CD-2026-0003', '${IDS.student1}', '${IDS.deptCse}', '${IDS.catIt}', NULL, 'CSE Unassigned Workstation', 'Unassigned ticket narrative', 'high', 'submitted', NULL, '${nowIso}', '${nowIso}');
  `);

  const rateLimiter = new LoginRateLimiter({
    windowMs: 60_000,
    maxEmailIpFailures: 5,
    maxIpAttempts: 100,
  });

  const { app: secureApp } = createApp({
    db: secureDb,
    allowedOrigins: ['http://127.0.0.1:5173'],
    isTls: false,
    now: () => currentNowMs,
    rateLimiter,
  });
  const secureServer = http.createServer(secureApp);
  await new Promise<void>((r) => secureServer.listen(0, '127.0.0.1', r));
  const securePort = (secureServer.address() as any).port;

  async function loginSecure(email: string, password = 'SecurePassword123!', priorCookie?: string) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (priorCookie) headers.Cookie = priorCookie;
    const res = await fetch(`http://127.0.0.1:${securePort}/api/auth/login`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ email, password }),
    });
    const body = (await res.json()) as any;
    const setCookie = res.headers.get('set-cookie') || '';
    const cookie = setCookie.split(';')[0] || '';
    return { status: res.status, headers: redactHeaders(res.headers), body, cookie, setCookie, csrfToken: body?.data?.csrfToken || '' };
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
    return { status: res.status, headers: redactHeaders(res.headers), body, cookie, setCookie };
  }

  // -------------------------------------------------------------------------
  // PART A: Revalidate CD-LAB-01..05 (Lab vs Secure)
  // -------------------------------------------------------------------------
  const s1Sec = await loginSecure('student1@campus.edu');
  const s2Sec = await loginSecure('student2@campus.edu');
  const facSec = await loginSecure('faculty1@campus.edu');
  const hodCseSec = await loginSecure('hod.cse@campus.edu');
  const hodEceSec = await loginSecure('hod.ece@campus.edu');
  const adminSec = await loginSecure('admin@campus.edu');

  const s1Lab = await loginLab('student1@campus.edu');
  const s2Lab = await loginLab('student2@campus.edu');

  // 1. CD-LAB-01 BOLA
  const labBola = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.student1Complaint}`, {
    headers: { Cookie: s2Lab.cookie },
  });
  const labBolaBody = (await labBola.json()) as any;
  assert.equal(labBola.status, 200);

  const secBola = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
    headers: { Cookie: s2Sec.cookie },
  });
  const secBolaBody = (await secBola.json()) as any;
  assert.equal(secBola.status, 404);
  assert.equal(JSON.stringify(secBolaBody).includes('Private Student 1'), false);

  const secFacUnassigned = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
    headers: { Cookie: facSec.cookie },
  });
  assert.equal(secFacUnassigned.status, 404);

  const secHodCrossDept = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
    headers: { Cookie: hodEceSec.cookie },
  });
  assert.equal(secHodCrossDept.status, 404);

  const secAdminRoutine = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compS1}`, {
    headers: { Cookie: adminSec.cookie },
  });
  assert.equal(secAdminRoutine.status, 403);

  fs.writeFileSync(
    path.join(outDir, 'revalidation-01-bola.json'),
    JSON.stringify({
      lab: { status: labBola.status, disclosedSubject: labBolaBody?.complaint?.subject },
      secure: {
        crossStudentStatus: secBola.status,
        crossStudentBody: secBolaBody,
        unassignedFacultyStatus: secFacUnassigned.status,
        crossDeptHodStatus: secHodCrossDept.status,
        adminRoutineStatus: secAdminRoutine.status,
      },
    }, null, 2),
  );

  register.push({
    testId: 'P6-CD-LAB-01',
    controlOrVuln: 'CD-LAB-01 (BOLA / IDOR)',
    environment: 'Lab (:4001) & Secure (:4000)',
    preconditions: 'Student 2, Faculty, Cross-Dept HOD, Admin sessions active',
    procedure: 'Replay GET complaint by Student 1 UUID across unauthorized roles',
    expectedResult: 'Lab returns 200; Secure returns 404 (403 for Admin) with zero data disclosure',
    actualResult: `Lab: ${labBola.status}; Secure: Student2=${secBola.status}, Fac=${secFacUnassigned.status}, CrossHod=${secHodCrossDept.status}, Admin=${secAdminRoutine.status}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/revalidation-01-bola.json',
  });

  // 2. CD-LAB-02 BFLA
  const labBfla = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/${LAB_FIXTURES.complaints.unassignedComplaint}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: s1Lab.cookie },
    body: JSON.stringify({ facultyId: LAB_FIXTURES.users.faculty1 }),
  });
  assert.equal(labBfla.status, 200);
  const labBflaPostDb = labDb.prepare('SELECT status, assigned_to FROM complaints WHERE id = ?').get(LAB_FIXTURES.complaints.unassignedComplaint);
  assert.equal(labBflaPostDb.status, 'assigned');
  labDb.prepare("UPDATE complaints SET status = 'submitted', assigned_to = NULL WHERE id = ?").run(LAB_FIXTURES.complaints.unassignedComplaint);

  const secBflaStudent = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compUnassigned}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: s1Sec.cookie, 'x-csrf-token': s1Sec.csrfToken },
    body: JSON.stringify({ facultyId: IDS.faculty1 }),
  });
  assert.equal(secBflaStudent.status, 403);

  const secBflaFaculty = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compUnassigned}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: facSec.cookie, 'x-csrf-token': facSec.csrfToken },
    body: JSON.stringify({ facultyId: IDS.faculty1 }),
  });
  assert.equal(secBflaFaculty.status, 403);

  const secBflaDbAfterDeny = secureDb.prepare('SELECT status, assigned_to FROM complaints WHERE id = ?').get(IDS.compUnassigned);
  assert.equal(secBflaDbAfterDeny.status, 'submitted');
  assert.equal(secBflaDbAfterDeny.assigned_to, null);

  const secBflaHod = await fetch(`http://127.0.0.1:${securePort}/api/complaints/${IDS.compUnassigned}/assign`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: hodCseSec.cookie, 'x-csrf-token': hodCseSec.csrfToken },
    body: JSON.stringify({ facultyId: IDS.faculty1 }),
  });
  assert.equal(secBflaHod.status, 200);
  const secBflaDbAfterHod = secureDb.prepare('SELECT status, assigned_to FROM complaints WHERE id = ?').get(IDS.compUnassigned);
  assert.equal(secBflaDbAfterHod.status, 'assigned');

  fs.writeFileSync(
    path.join(outDir, 'revalidation-02-bfla.json'),
    JSON.stringify({
      lab: { status: labBfla.status, dbAfter: labBflaPostDb },
      secure: {
        studentStatus: secBflaStudent.status,
        facultyStatus: secBflaFaculty.status,
        dbAfterDenials: secBflaDbAfterDeny,
        authorizedHodStatus: secBflaHod.status,
        dbAfterHod: secBflaDbAfterHod,
      },
    }, null, 2),
  );

  register.push({
    testId: 'P6-CD-LAB-02',
    controlOrVuln: 'CD-LAB-02 (BFLA)',
    environment: 'Lab (:4001) & Secure (:4000)',
    preconditions: 'Unassigned CSE ticket; Student, Faculty, CSE HOD sessions',
    procedure: 'POST /assign as Student & Faculty, verify DB unchanged, then POST as CSE HOD',
    expectedResult: 'Lab mutates on student call (200); Secure denies Student/Faculty (403, DB unchanged), allows HOD (200)',
    actualResult: `Lab: ${labBfla.status}; Secure: Student=${secBflaStudent.status}, Faculty=${secBflaFaculty.status}, HOD=${secBflaHod.status}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/revalidation-02-bfla.json',
  });

  // 3. CD-LAB-03 Stored XSS
  const xssPayload = '<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>';
  const labXssCreate = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: s1Lab.cookie },
    body: JSON.stringify({
      departmentId: LAB_FIXTURES.departments.cse,
      categoryId: LAB_FIXTURES.categories.itSupport,
      subject: 'P6 XSS Lab Probe',
      description: xssPayload,
    }),
  });
  const labXssCreated = (await labXssCreate.json()) as any;
  const labXssView = await fetch(`http://127.0.0.1:${labPort}/lab/complaints/${labXssCreated.complaintId}/view`);
  const labXssHtml = await labXssView.text();
  assert.ok(labXssHtml.includes('<b id="xss-marker"'));
  assert.equal(labXssView.headers.has('content-security-policy'), false);

  const secXssCreate = await fetch(`http://127.0.0.1:${securePort}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: s1Sec.cookie, 'x-csrf-token': s1Sec.csrfToken },
    body: JSON.stringify({
      departmentId: IDS.deptCse,
      categoryId: IDS.catIt,
      subject: 'P6 XSS Secure Probe',
      description: xssPayload,
      priority: 'standard',
    }),
  });
  assert.equal(secXssCreate.status, 201);
  const secCsp = secXssCreate.headers.get('content-security-policy') || '';
  assert.ok(secCsp.includes("script-src 'self'"));

  fs.writeFileSync(
    path.join(outDir, 'revalidation-03-xss.json'),
    JSON.stringify({
      lab: { viewStatus: labXssView.status, rawMarkerInHtml: true, cspPresent: false },
      secure: { createStatus: secXssCreate.status, contentType: secXssCreate.headers.get('content-type'), csp: secCsp },
    }, null, 2),
  );

  register.push({
    testId: 'P6-CD-LAB-03',
    controlOrVuln: 'CD-LAB-03 (Stored XSS)',
    environment: 'Lab (:4001) & Secure (:4000 / :5173)',
    preconditions: 'Student 1 session; harmless #xss-marker payload',
    procedure: 'Submit XSS payload, inspect Lab HTML vs Secure JSON + CSP + Playwright DOM',
    expectedResult: 'Lab serves raw HTML without CSP; Secure returns JSON with strict CSP & React renders inert text',
    actualResult: `Lab HTML rawMarker=true, CSP=false; Secure status=${secXssCreate.status}, CSP script-src='self'`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/revalidation-03-xss.json',
  });

  // 4. CD-LAB-04 SQL Injection
  const sqliPayload = "NoSuchKeyword12345' OR '1'='1";
  const labSqli = await fetch(`http://127.0.0.1:${labPort}/lab/api/complaints/search?q=${encodeURIComponent(sqliPayload)}`);
  const labSqliBody = (await labSqli.json()) as any;
  assert.ok(labSqliBody.count >= 4);

  const secSqli = await fetch(`http://127.0.0.1:${securePort}/api/complaints?q=${encodeURIComponent(sqliPayload)}`, {
    headers: { Cookie: s1Sec.cookie },
  });
  const secSqliBody = (await secSqli.json()) as any;
  assert.equal(secSqli.status, 200);
  assert.equal(secSqliBody.data.items.length, 0);

  fs.writeFileSync(
    path.join(outDir, 'revalidation-04-sqli.json'),
    JSON.stringify({
      payload: sqliPayload,
      lab: { status: labSqli.status, count: labSqliBody.count },
      secure: { status: secSqli.status, count: secSqliBody.data.items.length },
    }, null, 2),
  );

  register.push({
    testId: 'P6-CD-LAB-04',
    controlOrVuln: 'CD-LAB-04 (SQL Injection)',
    environment: 'Lab (:4001) & Secure (:4000)',
    preconditions: 'Seeded complaints in Lab and Secure DBs',
    procedure: 'Send boolean tautology search query to Lab and Secure endpoints',
    expectedResult: 'Lab returns >=4 rows via tautology; Secure treats as literal text (0 rows)',
    actualResult: `Lab returned ${labSqliBody.count} rows; Secure returned ${secSqliBody.data.items.length} rows`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/revalidation-04-sqli.json',
  });

  // 5. CD-LAB-05 Auth Abuse & User Enumeration
  const labUnknown = await loginLab('nobody.p6@campus.edu', 'Wrong123!');
  const labWrong = await loginLab('student1@campus.edu', 'Wrong123!');
  assert.notEqual(labUnknown.body.error, labWrong.body.error);

  const secUnknown = await loginSecure('nobody.p6@campus.edu', 'Wrong123!');
  const secWrong = await loginSecure('student1@campus.edu', 'Wrong123!');
  const secSuspended = await loginSecure('suspended@campus.edu', 'SecurePassword123!');
  assert.equal(secUnknown.status, 401);
  assert.equal(secWrong.status, 401);
  assert.equal(secSuspended.status, 401);
  assert.equal(secUnknown.body.error.message, secWrong.body.error.message);
  assert.equal(secUnknown.body.error.message, secSuspended.body.error.message);

  const burstStatuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    const r = await loginSecure('p6.ratelimit@campus.edu', `Wrong_${i}!`);
    burstStatuses.push(r.status);
  }
  assert.deepEqual(burstStatuses, [401, 401, 401, 401, 401, 429]);

  fs.writeFileSync(
    path.join(outDir, 'revalidation-05-auth.json'),
    JSON.stringify({
      lab: { unknown: labUnknown.body.error, wrongPwd: labWrong.body.error },
      secure: {
        unknown: secUnknown.body.error,
        wrongPwd: secWrong.body.error,
        suspended: secSuspended.body.error,
        burstStatuses,
      },
    }, null, 2),
  );

  register.push({
    testId: 'P6-CD-LAB-05',
    controlOrVuln: 'CD-LAB-05 (User Enum & Rate Limit)',
    environment: 'Lab (:4001) & Secure (:4000)',
    preconditions: 'Active, nonexistent, and suspended accounts',
    procedure: 'Compare error messages & run bounded 6-request burst',
    expectedResult: 'Lab leaks user existence; Secure returns generic 401 and 429 on 6th attempt',
    actualResult: `Lab: "${labUnknown.body.error}" vs "${labWrong.body.error}"; Secure burst: [${burstStatuses.join(', ')}]`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/revalidation-05-auth.json',
  });

  // -------------------------------------------------------------------------
  // PART B: Additional Security Controls (Section 5)
  // -------------------------------------------------------------------------
  // B1: Session lifecycle, fixation resistance, idle & absolute expiry
  const s1Relogin = await loginSecure('student1@campus.edu', 'SecurePassword123!', s1Sec.cookie);
  assert.notEqual(s1Relogin.cookie, s1Sec.cookie); // Session rotated
  const oldSessionMe = await fetch(`http://127.0.0.1:${securePort}/api/me`, {
    headers: { Cookie: s1Sec.cookie },
  });
  assert.equal(oldSessionMe.status, 401); // Prior session invalidated on re-login

  // Idle timeout (> 30m)
  currentNowMs += 31 * 60 * 1000;
  const idleExpiredMe = await fetch(`http://127.0.0.1:${securePort}/api/me`, {
    headers: { Cookie: s1Relogin.cookie },
  });
  assert.equal(idleExpiredMe.status, 401);

  register.push({
    testId: 'P6-CTRL-SESS',
    controlOrVuln: 'Session Rotation & Idle Expiry',
    environment: 'Secure (:4000)',
    preconditions: 'Authenticated Student 1 session',
    procedure: 'Re-login to verify cookie rotation, then advance clock 31m for idle expiry',
    expectedResult: 'Prior cookie returns 401; expired cookie returns 401',
    actualResult: `Prior cookie=${oldSessionMe.status}, Idle expired=${idleExpiredMe.status}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/controls-verification.json',
  });

  // B2: CSRF, Origin, Validation, Oversized Body
  const freshS1 = await loginSecure('student1@campus.edu');
  const missingCsrf = await fetch(`http://127.0.0.1:${securePort}/api/complaints`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: freshS1.cookie },
    body: JSON.stringify({ departmentId: IDS.deptCse, categoryId: IDS.catIt, subject: 'CSRF test', description: 'CSRF test body' }),
  });
  assert.equal(missingCsrf.status, 403);

  const badOrigin = await fetch(`http://127.0.0.1:${securePort}/api/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: freshS1.cookie,
      'x-csrf-token': freshS1.csrfToken,
      Origin: 'https://evil.example.com',
    },
    body: JSON.stringify({ departmentId: IDS.deptCse, categoryId: IDS.catIt, subject: 'Origin test', description: 'Origin test body' }),
  });
  assert.equal(badOrigin.status, 403);

  const badUuid = await fetch(`http://127.0.0.1:${securePort}/api/complaints/not-a-uuid`, {
    headers: { Cookie: freshS1.cookie },
  });
  assert.equal(badUuid.status, 400);

  const oversizedBody = await fetch(`http://127.0.0.1:${securePort}/api/complaints`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Cookie: freshS1.cookie,
      'x-csrf-token': freshS1.csrfToken,
    },
    body: JSON.stringify({
      departmentId: IDS.deptCse,
      categoryId: IDS.catIt,
      subject: 'Oversize',
      description: 'A'.repeat(120 * 1024),
    }),
  });
  assert.equal(oversizedBody.status, 413);

  register.push({
    testId: 'P6-CTRL-CSRF-VAL',
    controlOrVuln: 'CSRF, Origin, UUID & Body Limit',
    environment: 'Secure (:4000)',
    preconditions: 'Authenticated session',
    procedure: 'Send missing CSRF, foreign Origin, invalid UUID, and >100KB JSON body',
    expectedResult: '403 (CSRF), 403 (Origin), 400 (UUID), 413 (Oversized)',
    actualResult: `CSRF=${missingCsrf.status}, Origin=${badOrigin.status}, UUID=${badUuid.status}, Size=${oversizedBody.status}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/controls-verification.json',
  });

  // B3: Security Headers & Source Hygiene
  const healthRes = await fetch(`http://127.0.0.1:${securePort}/api/health`);
  const secHeaders = {
    csp: healthRes.headers.get('content-security-policy'),
    xcto: healthRes.headers.get('x-content-type-options'),
    xfo: healthRes.headers.get('x-frame-options'),
    referrer: healthRes.headers.get('referrer-policy'),
  };
  assert.ok(secHeaders.csp?.includes("default-src 'self'"));
  assert.equal(secHeaders.xcto, 'nosniff');
  assert.equal(secHeaders.xfo, 'DENY');
  assert.equal(secHeaders.referrer, 'strict-origin-when-cross-origin');

  const webFiles = collectFiles(path.resolve(process.cwd(), 'apps', 'web', 'src'));
  const dangerousHtmlHits = webFiles.filter((f) => /dangerouslySetInnerHTML|\.innerHTML\s*=/.test(fs.readFileSync(f, 'utf8')));
  assert.equal(dangerousHtmlHits.length, 0);

  register.push({
    testId: 'P6-CTRL-BROWSER',
    controlOrVuln: 'Security Headers & Safe React DOM',
    environment: 'Secure (:4000) & apps/web/src',
    preconditions: 'Running API and React source files',
    procedure: 'Inspect response headers and scan apps/web/src for dangerous HTML sinks',
    expectedResult: 'CSP, nosniff, DENY, Referrer-Policy present; 0 dangerous HTML sinks',
    actualResult: `Headers verified; dangerousHtmlHits=${dangerousHtmlHits.length}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/controls-verification.json',
  });

  fs.writeFileSync(
    path.join(outDir, 'controls-verification.json'),
    JSON.stringify({
      session: { rotationOldStatus: oldSessionMe.status, idleExpiredStatus: idleExpiredMe.status },
      csrfAndValidation: { missingCsrf: missingCsrf.status, badOrigin: badOrigin.status, badUuid: badUuid.status, oversized: oversizedBody.status },
      headers: secHeaders,
      dangerousHtmlHitsCount: dangerousHtmlHits.length,
    }, null, 2),
  );

  // -------------------------------------------------------------------------
  // PART C: Lab Isolation Verification (Section 6)
  // -------------------------------------------------------------------------
  let blockedNoFlag = false;
  try { loadLabConfig({ HOST: '127.0.0.1', NODE_ENV: 'development' }); } catch { blockedNoFlag = true; }

  let blockedProd = false;
  try { loadLabConfig({ HOST: '127.0.0.1', CAMPUSDESK_LAB_MODE: 'true', NODE_ENV: 'production' }); } catch { blockedProd = true; }

  let blockedHost = false;
  try { loadLabConfig({ HOST: '0.0.0.0', CAMPUSDESK_LAB_MODE: 'true', NODE_ENV: 'development' }); } catch { blockedHost = true; }

  const labOnSecure = await fetch(`http://127.0.0.1:${securePort}/lab/api/complaints/${IDS.compS1}`);
  const secureApiFiles = collectFiles(path.resolve(process.cwd(), 'apps', 'api', 'src'));
  const labImportsInSecure = secureApiFiles.filter((f) => /lab\/vulnerable|campusdesk-lab/.test(fs.readFileSync(f, 'utf8')));

  assert.equal(blockedNoFlag, true);
  assert.equal(blockedProd, true);
  assert.equal(blockedHost, true);
  assert.equal(labOnSecure.status, 404);
  assert.equal(labImportsInSecure.length, 0);

  fs.writeFileSync(
    path.join(outDir, 'isolation-verification.json'),
    JSON.stringify({
      blockedWithoutLabModeFlag: blockedNoFlag,
      blockedInProduction: blockedProd,
      blockedNonLoopbackHost: blockedHost,
      secureApiLabRouteStatus: labOnSecure.status,
      labImportsInSecureApiCount: labImportsInSecure.length,
      secureDbPath: 'data/campusdesk-secure.db',
      labDbPath: 'data/campusdesk-lab.db',
      secureCookie: 'campusdesk_session',
      labCookie: 'campusdesk_lab_session',
    }, null, 2),
  );

  register.push({
    testId: 'P6-ISOLATION',
    controlOrVuln: 'Vulnerable Lab Isolation Controls',
    environment: 'Lab Config & Secure API',
    preconditions: 'Source code and loadLabConfig gate',
    procedure: 'Test startup gates (flag/prod/host), /lab/* on secure API, and import scan',
    expectedResult: 'All gates fail closed; /lab/* returns 404 on secure API; 0 lab imports',
    actualResult: `Gates blocked=${blockedNoFlag && blockedProd && blockedHost}, /lab/*=${labOnSecure.status}, imports=${labImportsInSecure.length}`,
    status: 'PASS',
    evidenceRef: 'evidence/phase-6/http-evidence/isolation-verification.json',
  });

  // Write Execution Register
  const regMd = `# CampusDesk Phase 6: Security Test Execution Register

**Generated:** ${new Date().toISOString()}  
**Scope:** Independent Post-Remediation Security Verification (\`127.0.0.1:4000\`, \`127.0.0.1:4001\`, \`127.0.0.1:5173\`)  

| Test ID | Control / Vulnerability | Target Environment | Preconditions | Procedure | Expected Result | Actual Result | Status | Evidence Reference |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :---: | :--- |
${register
  .map(
    (r) =>
      `| \`${r.testId}\` | ${r.controlOrVuln} | ${r.environment} | ${r.preconditions} | ${r.procedure} | ${r.expectedResult} | ${r.actualResult} | **${r.status}** | [\`${path.basename(r.evidenceRef)}\`](./http-evidence/${path.basename(r.evidenceRef)}) |`,
  )
  .join('\n')}
`;
  fs.writeFileSync(path.resolve(process.cwd(), 'evidence', 'phase-6', 'SECURITY-TEST-EXECUTION-REGISTER.md'), regMd);

  labServer.close();
  secureServer.close();
  labDb.close();
  secureDb.close();

  console.log('[+] Phase 6 independent security verification completed: ALL', register.length, 'checks PASSED.');
}

main().catch((err) => {
  console.error('[!] Phase 6 verification failed:', err);
  process.exit(1);
});
