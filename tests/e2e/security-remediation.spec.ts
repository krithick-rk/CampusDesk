import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  fetchJsonViaPage,
  getSeedCredentials,
  loginViaUi,
  logoutViaUi,
  openComplaintDetail,
  selectNonEmptyOption,
} from './helpers.js';

const REM_SCREENSHOT_DIR = path.resolve(process.cwd(), 'evidence', 'remediation', 'screenshots');

test.describe('Phase 5: Security Remediation & Attack-Reproduction E2E Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(REM_SCREENSHOT_DIR, { recursive: true });
  });

  test('Verify all five VAPT remediations end-to-end and capture remediation screenshots', async ({ page }) => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    const student1Creds = getSeedCredentials('student');
    const student2Creds = { ...student1Creds, email: 'student2@campus.edu' };
    const hodCreds = getSeedCredentials('hod');

    // -------------------------------------------------------------------------
    // 1. CD-LAB-05 (Part A): Generic Authentication Failure
    // -------------------------------------------------------------------------
    await page.goto('/login', { waitUntil: 'networkidle' });
    await page.getByLabel(/email/i).fill('nonexistent.probe@campus.edu');
    await page.getByLabel(/password/i).fill('WrongPassword123!');
    await page.getByRole('button', { name: /sign in|log in/i }).click();
    await expect(page.getByText(/invalid email or password/i)).toBeVisible();
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-07-generic-auth-failure.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 2. CD-LAB-05 (Part B): Rate Limiting on Repeated Failed Logins
    // -------------------------------------------------------------------------
    // Use a dedicated probe email so legitimate accounts remain unthrottled
    for (let i = 0; i < 6; i++) {
      await page.getByLabel(/email/i).fill('ratelimit.probe@campus.edu');
      await page.getByLabel(/password/i).fill(`WrongAttempt_${i}!`);
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/auth/login')),
        page.getByRole('button', { name: /sign in|log in/i }).click(),
      ]);
    }
    await expect(page.getByText(/too many attempts/i)).toBeVisible();
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-08-auth-rate-limit.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 3. Normal Login & Dashboard Access (Student 1)
    // -------------------------------------------------------------------------
    await loginViaUi(page, student1Creds);
    await expect(page.getByRole('heading', { name: /my complaints/i })).toBeVisible();
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-09-normal-login-dashboard.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 4. CD-LAB-03: Stored XSS Payload Submitted & Safely Rendered as Text
    // -------------------------------------------------------------------------
    const consoleMessages: string[] = [];
    page.on('console', (msg) => consoleMessages.push(msg.text()));

    const xssPayload = '<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>';
    const xssSubject = `XSS Remediation Check ${Date.now()}`;

    await page.getByRole('link', { name: /submit new complaint|new complaint/i }).first().click();
    await expect(page.getByRole('heading', { name: /submit new complaint/i })).toBeVisible();

    const deptSelect = page.getByLabel(/department/i).first();
    if ((await deptSelect.count()) > 0 && (await deptSelect.isVisible())) {
      await selectNonEmptyOption(deptSelect, /computer science/i);
    }
    await selectNonEmptyOption(page.getByLabel(/category/i).first(), /it support|facilities/i);
    await page.getByLabel(/subject/i).fill(xssSubject);
    await page.getByLabel(/description/i).fill(xssPayload);
    await page.getByRole('button', { name: /submit complaint/i }).click();

    // Wait for navigation to detail view or dashboard
    await page.waitForURL(/\/complaints\//, { timeout: 15_000 }).catch(async () => {
      await openComplaintDetail(page, xssSubject);
    });
    await expect(page.getByText(xssPayload)).toBeVisible();

    // Verify no DOM injection and no script execution
    expect(await page.locator('#xss-marker').count()).toBe(0);
    expect(consoleMessages.some((m) => m.includes('XSS Executed'))).toBe(false);

    // Screenshot 5: Stored XSS safely rendered as inert text
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-05-stored-xss-safe-rendering.png'),
      fullPage: false,
    });

    // Extract the created complaint ID from the URL
    const currentUrl = page.url();
    const match = currentUrl.match(/\/complaints\/([0-9a-f-]+)/i);
    expect(match).not.toBeNull();
    const student1ComplaintId = match![1]!;

    // Screenshot 1: Student's permitted complaint access
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-01-student-permitted-access.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 5. CD-LAB-02 (Part A): Unauthorized Assignment Denied (Student Session)
    // -------------------------------------------------------------------------
    const assignAttempt = await page.evaluate(async (cid: string) => {
      const csrfRes = await fetch('/api/auth/csrf', { credentials: 'include' });
      const csrfJson = (await csrfRes.json()) as { data?: { csrfToken?: string } };
      const csrfToken = csrfJson?.data?.csrfToken ?? '';
      const res = await fetch(`/api/complaints/${cid}/assign`, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': csrfToken,
        },
        body: JSON.stringify({ facultyId: 'd1d2d3d4-3333-4333-8333-000000000001' }),
      });
      return { status: res.status };
    }, student1ComplaintId);
    expect(assignAttempt.status).toBe(403);
    // Also verify UI shows no assignment controls for student
    await expect(page.getByRole('button', { name: /assign faculty/i })).toHaveCount(0);
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-03-unauthorized-assignment-denied.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 6. CD-LAB-04: SQL Injection Payload Treated as Literal Search Input
    // -------------------------------------------------------------------------
    await page.getByRole('link', { name: /my complaints|complaints/i }).first().click();
    await expect(page.getByRole('heading', { name: /my complaints/i })).toBeVisible();
    const searchInput = page.getByRole('searchbox', { name: /search/i });
    await searchInput.fill("NoSuchKeyword12345' OR '1'='1");
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/complaints') && r.url().includes('q=')),
      page.getByRole('button', { name: /apply filters/i }).click(),
    ]);
    await expect(page.getByText(/showing 0 complaints|no complaints|0 results|nothing found/i).first()).toBeVisible();
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-06-sqli-literal-search.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 7. CD-LAB-01: Cross-Student Complaint Access Denied (Student 2)
    // -------------------------------------------------------------------------
    await logoutViaUi(page);
    await loginViaUi(page, student2Creds);
    await page.goto(`/complaints/${student1ComplaintId}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/not found|unable to load|access denied/i).first()).toBeVisible();
    // Ensure Student 1's payload/subject is NOT rendered
    await expect(page.getByText(xssSubject)).toHaveCount(0);
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-02-cross-student-access-denied.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 8. CD-LAB-02 (Part B): Authorized HOD Assignment Working
    // -------------------------------------------------------------------------
    await logoutViaUi(page);
    await loginViaUi(page, hodCreds);
    await page.goto(`/complaints/${student1ComplaintId}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(xssSubject)).toBeVisible();

    const facultySelect = page.getByLabel(/assign faculty|faculty member/i).first();
    await selectNonEmptyOption(facultySelect, /priya|faculty/i);
    await page.getByRole('button', { name: /assign faculty|assign/i }).first().click();
    await expect(page.getByText(/assigned/i).first()).toBeVisible();
    await page.screenshot({
      path: path.join(REM_SCREENSHOT_DIR, 'rem-04-authorized-hod-assignment.png'),
      fullPage: false,
    });
  });
});
