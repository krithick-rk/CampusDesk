import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import {
  fetchJsonViaPage,
  getSeedCredentials,
  loginViaUi,
  logoutViaUi,
  navigatePrimaryNav,
  openComplaintDetail,
  selectNonEmptyOption,
} from './helpers.js';

const SCREENSHOT_DIR = path.resolve(process.cwd(), 'evidence', 'screenshots');
const SECURITY_DIR = path.resolve(process.cwd(), 'evidence', 'security');

test.describe('Phase 2.5: Application Evidence Capture and Security Verification', () => {
  test.beforeAll(() => {
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.mkdirSync(SECURITY_DIR, { recursive: true });
  });

  test('Capture complete UI screenshots and security verifications', async ({ page, context }) => {
    test.setTimeout(180_000);
    // Set standard desktop viewport for crisp, legible evidence
    await page.setViewportSize({ width: 1280, height: 800 });

    // -------------------------------------------------------------------------
    // 1. Login Screen
    // -------------------------------------------------------------------------
    await page.goto('/login', { waitUntil: 'networkidle' });
    await expect(page.getByLabel(/email/i)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '01-login-screen.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 2. Student Dashboard
    // -------------------------------------------------------------------------
    const student1Creds = getSeedCredentials('student');
    await loginViaUi(page, student1Creds);
    await expect(page.getByRole('heading', { name: /my complaints/i })).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '02-student-dashboard.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 3. Student Complaint Submission Form
    // -------------------------------------------------------------------------
    const submitLink = page.getByRole('link', { name: /submit new complaint|new complaint/i }).first();
    await submitLink.click();
    await expect(page.getByRole('heading', { name: /submit new complaint/i })).toBeVisible();

    const timestamp = Date.now();
    const testSubject = `Lab A Workstation Kernel Panic ${timestamp}`;
    const testDescription = `Workstation A-14 in Linux Laboratory experiences reproducible kernel panic on booting kernel 6.8 during practical exams (session ${timestamp}).`;

    // Fill the submission form
    const deptSelect = page.getByLabel(/department/i).first();
    if ((await deptSelect.count()) > 0 && (await deptSelect.isVisible())) {
      await selectNonEmptyOption(deptSelect, /computer science/i);
    }
    const catSelect = page.getByLabel(/category/i).first();
    await selectNonEmptyOption(catSelect, /it support|facilities/i);
    const prioritySelect = page.getByLabel(/priority/i).first();
    if ((await prioritySelect.count()) > 0 && (await prioritySelect.isVisible())) {
      await selectNonEmptyOption(prioritySelect, /high/i);
    }
    await page.getByLabel(/subject/i).first().fill(testSubject);
    await page.getByLabel(/description/i).first().fill(testDescription);

    // Capture screenshot of filled form
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '03-student-complaint-submission.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 4. Student Complaint Details & Tracking
    // -------------------------------------------------------------------------
    await page.getByRole('button', { name: /submit complaint/i }).first().click();
    await expect(page.getByRole('heading', { name: new RegExp(testSubject, 'i') })).toBeVisible({
      timeout: 15_000,
    });

    // Get complaint ID from URL
    const url = page.url();
    const student1ComplaintId = url.split('/complaints/')[1]?.split('?')[0] || '';
    expect(student1ComplaintId).toMatch(/^[0-9a-f-]{36}$/);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '04-student-complaint-details.png'),
      fullPage: false,
    });

    await logoutViaUi(page);

    // -------------------------------------------------------------------------
    // 7 & 8. HOD Dashboard and Faculty Assignment
    // -------------------------------------------------------------------------
    const hodCreds = getSeedCredentials('hod');
    await loginViaUi(page, hodCreds);
    await expect(page.getByRole('heading', { name: /department oversight queue/i })).toBeVisible();

    // 7. HOD Dashboard
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '07-hod-dashboard.png'),
      fullPage: false,
    });

    // Open the student complaint as HOD to triage and assign
    await openComplaintDetail(page, testSubject);

    // 8. HOD Faculty Assignment
    await expect(page.getByRole('heading', { name: /assign faculty/i })).toBeVisible();
    const facultySelect = page
      .getByRole('combobox', { name: /faculty/i })
      .or(page.getByLabel(/faculty/i))
      .first();
    const facultyCreds = getSeedCredentials('faculty');
    await selectNonEmptyOption(facultySelect, new RegExp(facultyCreds.email, 'i'));

    // Capture HOD faculty assignment view
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '08-hod-faculty-assignment.png'),
      fullPage: false,
    });

    // Complete the assignment
    await page.getByRole('button', { name: /assign faculty|reassign faculty|assign/i }).first().click();
    await expect(page.getByText(/assigned/i).first()).toBeVisible({ timeout: 10_000 });

    await logoutViaUi(page);

    // -------------------------------------------------------------------------
    // 5 & 6. Faculty Dashboard and Complaint Response
    // -------------------------------------------------------------------------
    await loginViaUi(page, facultyCreds);
    await expect(page.getByRole('heading', { name: /faculty assigned queue/i })).toBeVisible();

    // 5. Faculty Dashboard
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '05-faculty-dashboard.png'),
      fullPage: false,
    });

    // Open assigned ticket
    await openComplaintDetail(page, testSubject);

    // Start work: transition to in_progress
    const inProgressBtn = page.getByRole('button', { name: /in progress|start work|update status/i }).first();
    if ((await inProgressBtn.count()) > 0 && (await inProgressBtn.isVisible())) {
      await inProgressBtn.click();
    }

    // Post internal staff comment
    const commentBox = page.getByRole('textbox', { name: /comment|note/i }).or(page.locator('textarea#comment-body')).first();
    const visibilitySelect = page.getByLabel(/visibility/i).first();
    await selectNonEmptyOption(visibilitySelect, /internal_staff|internal staff/i);
    await commentBox.fill('Hardware vendor contacted: replacement memory module dispatched for unit A-14.');
    await page.getByRole('button', { name: /post comment|add comment/i }).first().click();
    await expect(page.getByText('Hardware vendor contacted', { exact: false })).toBeVisible();

    // Post student visible reply
    await selectNonEmptyOption(visibilitySelect, /student_visible|student visible/i);
    await commentBox.fill('Diagnostic complete: RAM module fault identified. Workstation scheduled for maintenance.');
    await page.getByRole('button', { name: /post comment|add comment/i }).first().click();
    await expect(page.getByText('Diagnostic complete', { exact: false })).toBeVisible();

    // 6. Faculty Complaint Response & Dual-Visibility Comments
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '06-faculty-complaint-response.png'),
      fullPage: false,
    });

    await logoutViaUi(page);

    // -------------------------------------------------------------------------
    // 9, 10 & 11. Administrator Dashboard, User Management, and Audit Logs
    // -------------------------------------------------------------------------
    const adminCreds = getSeedCredentials('admin');
    await loginViaUi(page, adminCreds);
    await expect(page.getByRole('heading', { name: /system administration & governance/i })).toBeVisible();

    // 9. Administrator Overview Dashboard
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '09-admin-dashboard.png'),
      fullPage: false,
    });

    // 10. Administrator User Management
    await navigatePrimaryNav(page, /users/i);
    await expect(page.getByText(/user provisioning & account governance/i)).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '10-admin-user-management.png'),
      fullPage: false,
    });

    // 11. Administrator Audit Logs
    await navigatePrimaryNav(page, /audit/i);
    await expect(page.getByRole('heading', { name: /audit events|security audit|audit/i })).toBeVisible();
    await expect(page.getByText(/AUTH_LOGIN_SUCCESS|COMPLAINT_CREATED|USER_CREATED|ROLE_CHANGE/i).first()).toBeVisible();
    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '11-admin-audit-logs.png'),
      fullPage: false,
    });

    await logoutViaUi(page);

    // =========================================================================
    // SECURITY EVIDENCE VERIFICATIONS (TASK 2)
    // =========================================================================

    // -------------------------------------------------------------------------
    // 12. Cross-Student BOLA / IDOR Rejection (404 NOT_FOUND)
    // -------------------------------------------------------------------------
    // Log in as student2 and attempt to open student1's complaint directly
    await loginViaUi(page, {
      role: 'student',
      email: 'student2@campus.edu',
      password: student1Creds.password,
    });

    await page.goto(`/complaints/${student1ComplaintId}`, { waitUntil: 'networkidle' });
    await expect(
      page.getByText(/not found|404|unable to find|does not exist/i).first(),
    ).toBeVisible({ timeout: 10_000 });

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '12-security-bola-cross-student-denied.png'),
      fullPage: false,
    });

    await logoutViaUi(page);

    // -------------------------------------------------------------------------
    // 13. Cross-Department Access Rejection (404 NOT_FOUND)
    // -------------------------------------------------------------------------
    // Log in as HOD ECE and attempt to access CSE complaint
    await loginViaUi(page, {
      role: 'hod',
      email: 'hod.ece@campus.edu',
      password: hodCreds.password,
    });

    await page.goto(`/complaints/${student1ComplaintId}`, { waitUntil: 'networkidle' });
    await expect(
      page.getByText(/not found|404|unable to find|does not exist/i).first(),
    ).toBeVisible({ timeout: 10_000 });

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '13-security-cross-department-denied.png'),
      fullPage: false,
    });

    await logoutViaUi(page);

    // -------------------------------------------------------------------------
    // 16. XSS Test Content Rendered Safely as Text (Zero DOM Injection)
    // -------------------------------------------------------------------------
    await loginViaUi(page, student1Creds);
    await page.goto('/complaints/new', { waitUntil: 'networkidle' });

    const xssPayload = '<b id="xss-marker">DOM_XSS_SAFE</b><script>alert("XSS")</script>';
    const xssSubject = `Security Test XSS Safe Text ${timestamp}`;
    const xssDescription = `Testing contextual HTML encoding with payload: ${xssPayload} to verify script tags are never executed.`;

    const xssCatSelect = page.getByLabel(/category/i).first();
    await selectNonEmptyOption(xssCatSelect);
    await page.getByLabel(/subject/i).first().fill(xssSubject);
    await page.getByLabel(/description/i).first().fill(xssDescription);
    await page.getByRole('button', { name: /submit complaint/i }).first().click();

    await expect(page.getByRole('heading', { name: new RegExp(xssSubject, 'i') })).toBeVisible({
      timeout: 15_000,
    });

    // Verify DOM security: #xss-marker MUST NOT exist in DOM as an HTML element
    const xssMarkerCount = await page.locator('#xss-marker').count();
    expect(xssMarkerCount).toBe(0);

    // Verify literal string is visible as escaped text
    await expect(page.getByText(xssPayload, { exact: false }).first()).toBeVisible();

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '16-security-xss-safe-rendering.png'),
      fullPage: false,
    });

    // -------------------------------------------------------------------------
    // 17. Internal Staff Comment Isolation (Hidden from Student)
    // -------------------------------------------------------------------------
    // Student navigates to the first complaint where faculty posted an internal note
    await page.goto(`/complaints/${student1ComplaintId}`, { waitUntil: 'networkidle' });
    await expect(page.getByText('Diagnostic complete', { exact: false })).toBeVisible();

    // Verify internal staff note is NOT present anywhere on the student view
    const internalNoteCount = await page
      .getByText('Hardware vendor contacted', { exact: false })
      .count();
    expect(internalNoteCount).toBe(0);

    await page.screenshot({
      path: path.join(SCREENSHOT_DIR, '17-security-internal-staff-note-isolation.png'),
      fullPage: false,
    });

    await logoutViaUi(page);
  });
});
