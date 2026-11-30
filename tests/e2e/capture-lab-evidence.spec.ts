import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { startLabServer } from '../../lab/vulnerable/api/server.js';
import { resetLabDatabase } from '../../lab/vulnerable/seed/reset-lab.js';

const LAB_SCREENSHOT_DIR = path.resolve(process.cwd(), 'lab', 'evidence', 'screenshots');

test.describe('Phase 3: Vulnerability Lab Evidence Capture (CD-LAB-01..05)', () => {
  let labInstance: { server: any; db: any };
  const labPort = 4001;

  test.beforeAll(async () => {
    fs.mkdirSync(LAB_SCREENSHOT_DIR, { recursive: true });
    // Ensure lab mode environment variables are set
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

  test('Capture complete vulnerability lab demonstrations and screenshots', async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1280, height: 800 });

    // 1. Lab Dashboard Landing Page
    await page.goto(`http://127.0.0.1:${labPort}/lab`, { waitUntil: 'networkidle' });
    await expect(page.getByText(/INTENTIONALLY VULNERABLE SECURITY LAB/i).first()).toBeVisible();
    await page.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-01-dashboard.png'),
      fullPage: false,
    });

    // 2. CD-LAB-01: BOLA / IDOR Demonstration
    // Log in as Student 2
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /student 2/i }).click();
    await page.waitForTimeout(500);

    // Execute BOLA Probe
    await page.getByRole('button', { name: /fetch complaint \(bola probe\)/i }).click();
    await expect(page.locator('#bola-result')).toBeVisible();
    await expect(page.locator('#bola-result')).toContainText('CD-LAB-01');
    await page.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-02-bola-idor.png'),
      fullPage: false,
    });

    // 3. CD-LAB-02: BFLA Demonstration
    // Log in as Student 1
    page.once('dialog', (dialog) => dialog.accept());
    await page.getByRole('button', { name: /student 1/i }).click();
    await page.waitForTimeout(500);

    // Execute BFLA Assignment as Student
    await page.getByRole('button', { name: /assign faculty as student/i }).click();
    await expect(page.locator('#bfla-result')).toBeVisible();
    await expect(page.locator('#bfla-result')).toContainText('CD-LAB-02');
    await page.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-03-bfla.png'),
      fullPage: false,
    });

    // 4. CD-LAB-04: SQL Injection Demonstration
    await page.getByRole('button', { name: /execute search \(sqli probe\)/i }).click();
    await expect(page.locator('#sqli-result')).toBeVisible();
    await expect(page.locator('#sqli-result')).toContainText('CD-LAB-04');
    await page.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-05-sqli.png'),
      fullPage: false,
    });

    // 5. CD-LAB-05: User Enumeration & No Rate Limit Demonstration
    await page.getByRole('button', { name: /test single login/i }).click();
    await expect(page.locator('#enum-result')).toBeVisible();
    await page.getByRole('button', { name: /rapid 6x probe/i }).click();
    await expect(page.locator('#enum-result')).toContainText('Zero 429 responses observed');
    await page.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-06-auth-enum.png'),
      fullPage: false,
    });

    // 6. CD-LAB-03: Stored XSS Demonstration
    // Submit XSS Complaint and open vulnerable view
    const [popup] = await Promise.all([
      page.waitForEvent('popup'),
      page.getByRole('button', { name: /submit & open vulnerable view/i }).click(),
    ]);
    await popup.waitForLoadState('domcontentloaded');
    await expect(popup.locator('#xss-marker')).toBeVisible();
    await popup.screenshot({
      path: path.join(LAB_SCREENSHOT_DIR, 'lab-04-stored-xss.png'),
      fullPage: false,
    });
    await popup.close();
  });
});
