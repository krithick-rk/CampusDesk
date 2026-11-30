import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  ApiTestHarness,
  SESSION_COOKIE_NAME,
  assertErrorEnvelope,
  assertSuccessEnvelope,
  extractSessionCookiePair,
  type TestFixtures,
} from './_helpers/test-harness.js';
import type { LoginResponseData, SessionResponseData } from '@campusdesk/shared';

describe('API Tests: Authentication & Session Lifecycle (AUTH-01..08)', () => {
  let harness: ApiTestHarness;
  let fixtures: TestFixtures;

  before(async () => {
    harness = await ApiTestHarness.start();
    fixtures = await harness.ensureFixtures();
  });

  after(async () => {
    await harness.close();
  });

  it('AUTH-01: valid account can authenticate and receive session cookie + CSRF token', async () => {
    const student = fixtures.users.studentCse1;
    const res = await harness.apiRequest<LoginResponseData>('/api/auth/login', {
      method: 'POST',
      body: {
        email: student.email,
        password: fixtures.passwords[student.email],
      },
      origin: harness.baseUrl,
    });

    const success = assertSuccessEnvelope(res, 200, 'AUTH-01 Login');
    assert.equal(success.data.user.email, student.email);
    assert.equal(success.data.user.role, 'student');
    assert.ok(typeof success.data.csrfToken === 'string' && success.data.csrfToken.length > 0);

    const cookiePair = extractSessionCookiePair(res.setCookies);
    assert.ok(cookiePair !== null, 'Must set session cookie');
    assert.ok(cookiePair.setCookieLine.includes('HttpOnly'), 'Cookie must be HttpOnly');
    assert.ok(cookiePair.setCookieLine.includes('SameSite=Strict'), 'Cookie must be SameSite=Strict');
  });

  it('AUTH-02: invalid password is rejected with generic error and identical shape', async () => {
    const student = fixtures.users.studentCse1;
    const res = await harness.apiRequest('/api/auth/login', {
      method: 'POST',
      body: {
        email: student.email,
        password: 'WrongPassword123!',
      },
      origin: harness.baseUrl,
    });

    const err = assertErrorEnvelope(res, 401, 'INVALID_CREDENTIALS', 'AUTH-02');
    assert.equal(err.error.message, 'Invalid email or password.');
  });

  it('AUTH-03: unknown email receives the exact same public error shape and message', async () => {
    const res = await harness.apiRequest('/api/auth/login', {
      method: 'POST',
      body: {
        email: 'nobody-exists@campus.edu',
        password: 'SomePassword123!',
      },
      origin: harness.baseUrl,
    });

    const err = assertErrorEnvelope(res, 401, 'INVALID_CREDENTIALS', 'AUTH-03');
    assert.equal(err.error.message, 'Invalid email or password.');
  });

  it('AUTH-04: suspended account cannot log in and receives generic error', async () => {
    const suspended = fixtures.users.suspendedStudent;
    const res = await harness.apiRequest('/api/auth/login', {
      method: 'POST',
      body: {
        email: suspended.email,
        password: fixtures.passwords[suspended.email],
      },
      origin: harness.baseUrl,
    });

    const err = assertErrorEnvelope(res, 401, 'INVALID_CREDENTIALS', 'AUTH-04');
    assert.equal(err.error.message, 'Invalid email or password.');
  });

  it('AUTH-05: session identifier rotates upon re-authentication', async () => {
    const student = fixtures.users.studentCse1;
    const pass = fixtures.passwords[student.email];

    const login1 = await harness.apiRequest<LoginResponseData>('/api/auth/login', {
      method: 'POST',
      body: { email: student.email, password: pass },
      origin: harness.baseUrl,
    });
    const cookie1 = extractSessionCookiePair(login1.setCookies);
    assert.ok(cookie1);

    const login2 = await harness.apiRequest<LoginResponseData>('/api/auth/login', {
      method: 'POST',
      body: { email: student.email, password: pass },
      origin: harness.baseUrl,
    });
    const cookie2 = extractSessionCookiePair(login2.setCookies);
    assert.ok(cookie2);

    assert.notEqual(cookie1.rawToken, cookie2.rawToken, 'Session token must rotate on re-login');
  });

  it('AUTH-06: logout invalidates the server-side session and clears cookie', async () => {
    const faculty = fixtures.users.facultyCse1;
    const client = await harness.loginAs(faculty.email, fixtures.passwords[faculty.email]);

    // Verify session is active
    const sessionRes1 = await client.request<SessionResponseData>('/api/auth/session');
    assertSuccessEnvelope(sessionRes1, 200, 'Session check before logout');

    // Logout
    const logoutRes = await client.request('/api/auth/logout', {
      method: 'POST',
      body: {},
    });
    assertSuccessEnvelope(logoutRes, 200, 'Logout');

    // Verify session cookie was cleared
    const cookiePair = extractSessionCookiePair(logoutRes.setCookies);
    assert.ok(cookiePair !== null);
    assert.equal(cookiePair.rawToken, '', 'Cookie token should be empty on logout');
    assert.ok(cookiePair.setCookieLine.includes('Max-Age=0') || cookiePair.setCookieLine.includes('Expires='));

    // Re-query session with old cookie must fail with 401
    const sessionRes2 = await client.request('/api/auth/session');
    assertErrorEnvelope(sessionRes2, 401, 'UNAUTHENTICATED', 'AUTH-06 post-logout');
  });

  it('AUTH-07: revoked/expired session cannot access protected endpoints', async () => {
    const res = await harness.apiRequest('/api/me', {
      method: 'GET',
      cookie: `${SESSION_COOKIE_NAME}=invalid-session-token-123456`,
    });
    assertErrorEnvelope(res, 401, 'UNAUTHENTICATED', 'AUTH-07');
  });

  it('AUTH-08: repeated failed login attempts trigger rate limiting (429)', async () => {
    const targetEmail = `rate-limit-test-${Date.now()}@campus.edu`;
    let gotRateLimited = false;

    for (let i = 0; i < 7; i++) {
      const res = await harness.apiRequest('/api/auth/login', {
        method: 'POST',
        body: {
          email: targetEmail,
          password: 'WrongPassword999!',
        },
        origin: harness.baseUrl,
      });

      if (res.status === 429) {
        gotRateLimited = true;
        assertErrorEnvelope(res, 429, 'RATE_LIMITED', 'AUTH-08');
        break;
      }
    }

    assert.ok(gotRateLimited, 'Rate limiter must return 429 after threshold');
  });
});
