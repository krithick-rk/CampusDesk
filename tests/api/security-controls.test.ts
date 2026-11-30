import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  ApiTestHarness,
  assertErrorEnvelope,
  assertSuccessEnvelope,
  type TestFixtures,
} from './_helpers/test-harness.js';
import type { CreateComplaintInput } from '@campusdesk/shared';

describe('API Tests: Security Controls (CSRF, Headers, Input, Injection, Errors, Audit)', () => {
  let harness: ApiTestHarness;
  let fixtures: TestFixtures;

  before(async () => {
    harness = await ApiTestHarness.start();
    fixtures = await harness.ensureFixtures();
  });

  after(async () => {
    await harness.close();
  });

  it('CSRF-01: Mutation endpoints require valid X-CSRF-Token matching session', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Omit CSRF token
    const resNoToken = await student.request('/api/complaints', {
      method: 'POST',
      csrfToken: null,
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Testing CSRF rejection on missing token',
        description: 'Detailed description for testing CSRF token enforcement.',
        priority: 'standard',
      },
    });
    assertErrorEnvelope(resNoToken, 403, 'CSRF_VALIDATION_FAILED');

    // Tampered/invalid CSRF token
    const resBadToken = await student.request('/api/complaints', {
      method: 'POST',
      csrfToken: 'invalld_tampered_csrf_token_value_000000000',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Testing CSRF rejection on tampered token',
        description: 'Detailed description for testing CSRF token enforcement.',
        priority: 'standard',
      },
    });
    assertErrorEnvelope(resBadToken, 403, 'CSRF_VALIDATION_FAILED');
  });

  it('CSRF-02: Disallowed foreign Origin is rejected', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    const foreignOriginRes = await student.request('/api/complaints', {
      method: 'POST',
      origin: 'https://attacker.evil.com',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Testing CSRF rejection on foreign origin',
        description: 'Detailed description for testing foreign origin rejection.',
        priority: 'standard',
      },
    });
    assertErrorEnvelope(foreignOriginRes, 403, 'CSRF_VALIDATION_FAILED');
  });

  it('HEAD-01: API responses enforce restrictive security headers', async () => {
    const res = await fetch(`${harness.baseUrl}/api/health`);
    assert.equal(res.status, 200);

    const headers = res.headers;
    assert.equal(headers.get('x-content-type-options'), 'nosniff', 'Must include nosniff');
    assert.equal(headers.get('x-frame-options'), 'DENY', 'Must include DENY for frame options');
    assert.ok(headers.get('content-security-policy'), 'Must include CSP');
    assert.ok(headers.get('referrer-policy'), 'Must include Referrer-Policy');
  });

  it('INPUT-01: Schema strictness rejects unknown properties on mutation routes', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Mass-assignment attempt with injected admin/status fields
    const res = await student.request('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Testing mass assignment rejection',
        description: 'Detailed description for testing unknown field rejection in Zod schema.',
        priority: 'standard',
        status: 'resolved', // Unknown property
        assignedTo: fixtures.users.adminRoutine.id, // Unknown property
      },
    });
    assertErrorEnvelope(res, 400, 'VALIDATION_ERROR');
  });

  it('INPUT-02: Invalid UUID parameter format returns 400 INVALID_UUID', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    const res = await student.request('/api/complaints/not-a-valid-uuid');
    assertErrorEnvelope(res, 400, 'INVALID_UUID');
  });

  it('INJ-01: Search inputs with SQL syntax characters execute safely via parameterization', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Boolean-based and stacked SQL injection payloads
    const injectionQueries = [
      "' OR '1'='1",
      "'; DROP TABLE complaints; --",
      "' UNION SELECT null, null, null --",
      "1' AND 1=1 --",
    ];

    for (const q of injectionQueries) {
      const res = await student.request(`/api/complaints?q=${encodeURIComponent(q)}`);
      // Must not crash with 500, must safely return 200 with 0 items (unless literally matching text)
      const envelope = assertSuccessEnvelope(res, 200);
      assert.equal(envelope.data.items.length, 0, `Payload ${q} must return 0 items safely without error`);
    }
  });

  it('ERR-01: Application errors never reveal raw SQL, file paths, or stack traces', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Trigger validation error
    const res = await student.request('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Short', // Too short, min 5 chars
        description: 'Short desc', // Too short, min 20 chars
      },
    });

    assertErrorEnvelope(res, 400, 'VALIDATION_ERROR');
    assert.ok(!res.rawText.includes('better-sqlite3'), 'Error output must not expose SQL drivers');
    assert.ok(!res.rawText.includes('\n    at '), 'Error output must not expose stack trace lines');
    assert.ok(!res.rawText.includes('node:internal'), 'Error output must not expose internal runtime files');
    assert.ok(!res.rawText.includes('D:\\'), 'Error output must not expose local filesystem paths');
  });
});
