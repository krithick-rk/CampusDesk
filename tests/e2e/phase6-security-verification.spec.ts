import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  getSeedCredentials,
  loginViaUi,
  logoutViaUi,
  openComplaintDetail,
  selectNonEmptyOption,
} from './helpers.js';

const P6_SCREENSHOT_DIR = path.resolve(process.cwd(), 'evidence', 'phase-6', 'screenshots');

test.describe('Phase 6: Independent Browser Security Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(P6_SCREENSHOT_DIR, { recursive: true });
  });

  test('Verify browser security controls and capture Phase 6 screenshots', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    const student1 = getSeedCredentials('student');
    const student2 = { ...student1, email: 'student2@campus.edu' };

    // 1. Auth Rate Limiting
    await page.goto('/login', { waitUntil: 'networkidle' });
    for (let i = 0; i < 6; i++) {
      await page.getByLabel(/email/i).fill('p6.browser.ratelimit@campus.edu');
      await page.getByLabel(/password/i).fill(`WrongPass_${i}!`);
      await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/auth/login')),
        page.getByRole('button', { name: /sign in|log in/i }).click(),
      ]);
    }
    await expect(page.getByText(/too many attempts/i)).toBeVisible();
    await page.screenshot({ path: path.join(P6_SCREENSHOT_DIR, 'p6-02-secure-auth-rate-limit.png') });

    // 2. Stored XSS Safe Rendering + CSP
    await loginViaUi(page, student1);
    const consoleLogs: string[] = [];
    page.on('console', (m) => consoleLogs.push(m.text()));

    const xssPayload = '<b id="xss-marker" style="color:#ef4444;">XSS_MARKER_ACTIVE</b><script>console.log("XSS Executed");</script>';
    const subject = `Phase 6 Browser XSS Check ${Date.now()}`;

    await page.getByRole('link', { name: /submit new complaint|new complaint/i }).first().click();
    const deptSelect = page.getByLabel(/department/i).first();
    if ((await deptSelect.count()) > 0 && (await deptSelect.isVisible())) {
      await selectNonEmptyOption(deptSelect, /computer science/i);
    }
    await selectNonEmptyOption(page.getByLabel(/category/i).first(), /it support|facilities/i);
    await page.getByLabel(/subject/i).fill(subject);
    await page.getByLabel(/description/i).fill(xssPayload);
    await page.getByRole('button', { name: /submit complaint/i }).click();

    await page.waitForURL(/\/complaints\//, { timeout: 15_000 }).catch(async () => {
      await openComplaintDetail(page, subject);
    });
    await expect(page.getByText(xssPayload)).toBeVisible();
    expect(await page.locator('#xss-marker').count()).toBe(0);
    expect(consoleLogs.some((t) => t.includes('XSS Executed'))).toBe(false);
    await page.screenshot({ path: path.join(P6_SCREENSHOT_DIR, 'p6-01-secure-xss-inert-dom.png') });

    const match = page.url().match(/\/complaints\/([0-9a-f-]+)/i);
    expect(match).not.toBeNull();
    const cid = match![1]!;

    // 3. SQLi Literal Search
    await page.getByRole('link', { name: /my complaints|complaints/i }).first().click();
    await page.getByRole('searchbox', { name: /search/i }).fill("NoSuchKeyword12345' OR '1'='1");
    await Promise.all([
      page.waitForResponse((r) => r.url().includes('/api/complaints') && r.url().includes('q=')),
      page.getByRole('button', { name: /apply filters/i }).click(),
    ]);
    await expect(page.getByText(/showing 0 complaints|no complaints/i).first()).toBeVisible();
    await page.screenshot({ path: path.join(P6_SCREENSHOT_DIR, 'p6-04-secure-sqli-literal-search.png') });

    // 4. Cross-Student BOLA Denial
    await logoutViaUi(page);
    await loginViaUi(page, student2);
    await page.goto(`/complaints/${cid}`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/not found|unable to load|access denied/i).first()).toBeVisible();
    await expect(page.getByText(subject)).toHaveCount(0);
    await page.screenshot({ path: path.join(P6_SCREENSHOT_DIR, 'p6-03-secure-bola-denied.png') });
  });
});
