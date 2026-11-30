import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { startLabServer } from '../../lab/vulnerable/api/server.js';
import { resetLabDatabase } from '../../lab/vulnerable/seed/reset-lab.js';

const VAPT_SCREENSHOT_DIR = path.resolve(process.cwd(), 'lab', 'evidence', 'vapt', 'screenshots');

test.describe('Phase 4: VAPT Visual Evidence Capture (CD-LAB-01..05)', () => {
  let labInstance: { server: any; db: any };
  const labPort = 4001;

  test.beforeAll(async () => {
    fs.mkdirSync(VAPT_SCREENSHOT_DIR, { recursive: true });
    process.env.CAMPUSDESK_LAB_MODE = 'true';
    process.env.NODE_ENV = 'development';
    process.env.HOST = '127.0.0.1';
    process.env.LAB_PORT = '4001';

    await resetLabDatabase();
    labInstance = startLabServer(labPort);
  });

  test.afterAll(async () => {
    await new Promise<void>((resolve) => {
      labInstance.server.close(() => {
        labInstance.db.close();
        resolve();
      });
    });
  });

  test('Capture genuine Phase 4 VAPT proof-of-concept visual evidence', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 850 });

    // 1. CD-LAB-01 BOLA: Student 2 accesses Student 1 grievance
    await page.goto(`http://127.0.0.1:${labPort}/lab`, { waitUntil: 'networkidle' });
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /student 2/i }).click();
    await page.waitForTimeout(400);

    await page.getByRole('button', { name: /fetch complaint \(bola probe\)/i }).click();
    await expect(page.locator('#bola-result')).toBeVisible();
    await expect(page.locator('#bola-result')).toContainText('CD-LAB-01');
    await page.screenshot({
      path: path.join(VAPT_SCREENSHOT_DIR, 'vapt-01-bola-unauthorized-access.png'),
      fullPage: false,
    });

    // 2. CD-LAB-02 BFLA: Student 1 assigns ticket to Faculty
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /student 1/i }).click();
    await page.waitForTimeout(400);

    await page.getByRole('button', { name: /assign faculty as student/i }).click();
    await expect(page.locator('#bfla-result')).toBeVisible();
    await expect(page.locator('#bfla-result')).toContainText('CD-LAB-02');
    await page.screenshot({
      path: path.join(VAPT_SCREENSHOT_DIR, 'vapt-02-bfla-student-assignment.png'),
      fullPage: false,
    });

    // 3. CD-LAB-04 SQL Injection: Boolean Tautology probe
    await page.getByRole('button', { name: /execute search \(sqli probe\)/i }).click();
    await expect(page.locator('#sqli-result')).toBeVisible();
    await expect(page.locator('#sqli-result')).toContainText('CD-LAB-04');
    await page.screenshot({
      path: path.join(VAPT_SCREENSHOT_DIR, 'vapt-04-sqli-tautology-results.png'),
      fullPage: false,
    });

    // 4. CD-LAB-05 User Enumeration & Rate Limit Bypass
    await page.getByRole('button', { name: /test single login/i }).click();
    await expect(page.locator('#enum-result')).toBeVisible();
    await page.getByRole('button', { name: /rapid 6x probe/i }).click();
    await expect(page.locator('#enum-result')).toContainText('Zero 429 responses observed');
    await page.screenshot({
      path: path.join(VAPT_SCREENSHOT_DIR, 'vapt-05-auth-user-enum-comparison.png'),
      fullPage: false,
    });

    // 5. CD-LAB-03 Stored XSS: Unencoded HTML view & script execution
    const consoleLogs: string[] = [];
    page.on('console', (msg) => consoleLogs.push(msg.text()));

    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('button', { name: /submit & open vulnerable view/i }).click(),
    ]);

    await popup.waitForLoadState('domcontentloaded');
    await expect(popup.locator('#xss-marker')).toBeVisible();
    await popup.screenshot({
      path: path.join(VAPT_SCREENSHOT_DIR, 'vapt-03-xss-dom-and-console.png'),
      fullPage: false,
    });
    await popup.close();
  });
});
