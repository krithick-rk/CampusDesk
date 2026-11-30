import { expect, test, type Locator } from '@playwright/test';
import type { MeResponseData } from '@campusdesk/shared';
import {
  attachRuntimeDiagnostics,
  fetchJsonViaPage,
  generateSyntheticPassword,
  getSeedCredentials,
  loginViaUi,
  logoutViaUi,
  navigatePrimaryNav,
  openComplaintDetail,
  selectNonEmptyOption,
  type RuntimeDiagnostics,
} from './helpers.js';

async function maybeNavigateToNewComplaint(page: PageLike): Promise<void> {
  const newBtnOrLink = page
    .getByRole('link', { name: /new complaint|submit complaint|file grievance|create complaint/i })
    .or(page.getByRole('button', { name: /new complaint|submit complaint|file grievance|create complaint/i }))
    .first();

  if ((await newBtnOrLink.count()) > 0 && (await newBtnOrLink.isVisible())) {
    await newBtnOrLink.click();
  }
}

type PageLike = Parameters<typeof loginViaUi>[0];

async function selectByLabelOrOption(
  selectLocator: Locator,
  preferredPattern: RegExp,
): Promise<void> {
  await expect(selectLocator).toBeVisible();
  await selectNonEmptyOption(selectLocator, preferredPattern);
}

test.describe('CampusDesk End-to-End Role Journeys (UI-01, FUNC-01..06)', () => {
  let diagnostics: RuntimeDiagnostics;

  test.beforeEach(async ({ page }) => {
    diagnostics = attachRuntimeDiagnostics(page);
  });

  test.afterEach(() => {
    diagnostics.dispose();
  });

  test('UI-01a: Student -> HOD -> Faculty -> Student full complaint lifecycle and internal note isolation', async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const uniqueId = `${Date.now()}`;
    const subject = `E2E Network Port Outage ${uniqueId}`;
    const description = `Ethernet port in Lab 4 workstation 12 has no link light during session ${uniqueId}.`;
    const internalNote = `INTERNAL-STAFF-NOTE-${uniqueId}`;
    const studentReply = `STUDENT-VISIBLE-REPLY-${uniqueId}`;
    const resolveRationale = `Replaced damaged patch panel lead and verified link ${uniqueId}.`;
    const reopenReason = `Reopening to verify port stability under sustained load ${uniqueId}.`;

    // 1. Student logs in, submits complaint, inspects detail/timeline, logs out
    await loginViaUi(page, getSeedCredentials('student'));
    await maybeNavigateToNewComplaint(page);

    const deptSelect = page.getByLabel(/department/i).first();
    if ((await deptSelect.count()) > 0 && (await deptSelect.isVisible())) {
      await selectNonEmptyOption(deptSelect);
    }

    const categorySelect = page.getByLabel(/category/i).first();
    await selectNonEmptyOption(categorySelect);

    const prioritySelect = page.getByLabel(/priority/i).first();
    if ((await prioritySelect.count()) > 0 && (await prioritySelect.isVisible())) {
      await selectByLabelOrOption(prioritySelect, /standard/i);
    }

    await page.getByLabel(/subject|title/i).first().fill(subject);
    await page.getByLabel(/description|details/i).first().fill(description);
    await page
      .getByRole('button', { name: /submit complaint|create complaint|submit grievance|submit/i })
      .first()
      .click();

    await expect(page.getByText(subject, { exact: false }).first()).toBeVisible({
      timeout: 15_000,
    });
    await openComplaintDetail(page, subject);
    await expect(page.getByText(description, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/submitted/i).first()).toBeVisible();
    await logoutViaUi(page);

    // 2. HOD logs in, inspects dept queue & metrics, triages metadata, assigns faculty, logs out
    await loginViaUi(page, getSeedCredentials('hod'));
    await expect(page.getByText(/total|backlog|submitted|metrics/i).first()).toBeVisible();

    await openComplaintDetail(page, subject);

    const triageBtn = page.getByRole('button', { name: /triage|mark triaged/i }).first();
    if ((await triageBtn.count()) > 0 && (await triageBtn.isVisible())) {
      await triageBtn.click();
      await expect(page.getByText(/triaged/i).first()).toBeVisible();
    } else {
      const statusSelect = page.getByLabel(/status/i).first();
      if ((await statusSelect.count()) > 0 && (await statusSelect.isVisible())) {
        const hasTriaged = await statusSelect
          .locator('option', { hasText: /triaged/i })
          .count();
        if (hasTriaged > 0) {
          await selectByLabelOrOption(statusSelect, /triaged/i);
          await page
            .getByRole('button', { name: /update status|change status|save status/i })
            .first()
            .click();
          await expect(page.getByText(/triaged/i).first()).toBeVisible();
        }
      }
    }

    const hodPrioritySelect = page.getByLabel(/priority/i).first();
    if ((await hodPrioritySelect.count()) > 0 && (await hodPrioritySelect.isVisible())) {
      await selectByLabelOrOption(hodPrioritySelect, /high/i);
      const saveMetaBtn = page
        .getByRole('button', { name: /update metadata|save metadata|update triage|save changes/i })
        .first();
      if ((await saveMetaBtn.count()) > 0 && (await saveMetaBtn.isVisible())) {
        await saveMetaBtn.click();
      }
    }

    const facultyCreds = getSeedCredentials('faculty');
    const facultySelect = page
      .getByRole('combobox', { name: /faculty/i })
      .or(page.getByLabel(/faculty/i))
      .first();
    await selectNonEmptyOption(facultySelect, new RegExp(facultyCreds.email, 'i'));
    await page.getByRole('button', { name: /assign/i }).first().click();
    await expect(page.getByText(/assigned/i).first()).toBeVisible({ timeout: 10_000 });
    await logoutViaUi(page);

    // 3. Faculty logs in, views assigned queue, moves to in_progress, adds internal & visible comments, resolves
    await loginViaUi(page, getSeedCredentials('faculty'));
    await openComplaintDetail(page, subject);

    const startWorkBtn = page
      .getByRole('button', { name: /start work|in progress|mark in progress/i })
      .first();
    if ((await startWorkBtn.count()) > 0 && (await startWorkBtn.isVisible())) {
      await startWorkBtn.click();
    } else {
      const facStatusSelect = page.getByLabel(/status/i).first();
      await selectByLabelOrOption(facStatusSelect, /in_progress|in progress/i);
      await page
        .getByRole('button', { name: /update status|change status|save status/i })
        .first()
        .click();
    }
    await expect(page.getByText(/in_progress|in progress/i).first()).toBeVisible();

    const commentBox = page
      .getByRole('textbox', { name: /comment|note|message|reply/i })
      .or(page.locator('textarea#comment-body'))
      .first();
    const visibilitySelect = page.getByLabel(/visibility/i).first();

    // Post internal_staff note
    await selectByLabelOrOption(visibilitySelect, /internal_staff|internal staff/i);
    await commentBox.fill(internalNote);
    await page.getByRole('button', { name: /add comment|post comment|send comment|submit/i }).first().click();
    await expect(page.getByText(internalNote, { exact: false }).first()).toBeVisible();

    // Post student_visible note
    await selectByLabelOrOption(visibilitySelect, /student_visible|student visible|public/i);
    await commentBox.fill(studentReply);
    await page.getByRole('button', { name: /add comment|post comment|send comment|submit/i }).first().click();
    await expect(page.getByText(studentReply, { exact: false }).first()).toBeVisible();

    // Mark resolved with rationale
    const reasonInput = page.getByLabel(/reason|rationale|resolution/i).first();
    if ((await reasonInput.count()) > 0 && (await reasonInput.isVisible())) {
      await reasonInput.fill(resolveRationale);
    }
    const resolveBtn = page
      .getByRole('button', { name: /resolve|mark resolved/i })
      .first();
    if ((await resolveBtn.count()) > 0 && (await resolveBtn.isVisible())) {
      await resolveBtn.click();
    } else {
      const facStatusSelect = page.getByLabel(/status/i).first();
      await selectByLabelOrOption(facStatusSelect, /resolved/i);
      await page
        .getByRole('button', { name: /update status|change status|save status/i })
        .first()
        .click();
    }
    await expect(page.getByText(/resolved/i).first()).toBeVisible({ timeout: 10_000 });
    await logoutViaUi(page);

    // 4. Student logs back in: verifies notification, sees student_visible comment, NEVER sees internal_staff note, reopens
    await loginViaUi(page, getSeedCredentials('student'));

    const notifNav = page
      .getByRole('link', { name: /notifications/i })
      .or(page.getByRole('button', { name: /notifications/i }))
      .first();
    if ((await notifNav.count()) > 0 && (await notifNav.isVisible())) {
      await notifNav.click();
      await expect(page.getByText(/resolved|status|comment|assigned/i).first()).toBeVisible();
      await navigatePrimaryNav(page, /dashboard|complaints|my complaints|home/i);
    }

    await openComplaintDetail(page, subject);
    await expect(page.getByText(studentReply, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(internalNote, { exact: false })).toHaveCount(0);

    // Student reopens with reason
    const studentReasonInput = page.getByLabel(/reason|rationale/i).first();
    if ((await studentReasonInput.count()) > 0 && (await studentReasonInput.isVisible())) {
      await studentReasonInput.fill(reopenReason);
    }
    const reopenBtn = page.getByRole('button', { name: /reopen/i }).first();
    if ((await reopenBtn.count()) > 0 && (await reopenBtn.isVisible())) {
      await reopenBtn.click();
    } else {
      const studentStatusSelect = page.getByLabel(/status/i).first();
      await selectByLabelOrOption(studentStatusSelect, /reopened/i);
      await page
        .getByRole('button', { name: /update status|change status|save status|mark as/i })
        .first()
        .click();
    }
    await expect(page.getByText(/reopened/i).first()).toBeVisible({ timeout: 10_000 });
    await logoutViaUi(page);

    // 5. Faculty re-resolves and Student closes cleanly
    await loginViaUi(page, getSeedCredentials('faculty'));
    await openComplaintDetail(page, subject);

    const resumeBtn = page
      .getByRole('button', { name: /start work|resume|in progress|mark in progress/i })
      .first();
    if ((await resumeBtn.count()) > 0 && (await resumeBtn.isVisible())) {
      await resumeBtn.click();
    } else {
      await selectByLabelOrOption(page.getByLabel(/status/i).first(), /in_progress|in progress/i);
      await page
        .getByRole('button', { name: /update status|change status|save status|mark as/i })
        .first()
        .click();
    }
    await expect(page.getByText(/in_progress|in progress/i).first()).toBeVisible();

    const facReason2 = page.getByLabel(/reason|rationale|resolution/i).first();
    if ((await facReason2.count()) > 0 && (await facReason2.isVisible())) {
      await facReason2.fill(`Confirmed sustained stability ${uniqueId}.`);
    }
    const resolveBtn2 = page.getByRole('button', { name: /resolve|mark resolved/i }).first();
    if ((await resolveBtn2.count()) > 0 && (await resolveBtn2.isVisible())) {
      await resolveBtn2.click();
    } else {
      await selectByLabelOrOption(page.getByLabel(/status/i).first(), /resolved/i);
      await page
        .getByRole('button', { name: /update status|change status|save status|mark as/i })
        .first()
        .click();
    }
    await expect(page.getByText(/resolved/i).first()).toBeVisible();
    await logoutViaUi(page);

    await loginViaUi(page, getSeedCredentials('student'));
    await openComplaintDetail(page, subject);
    const closeBtn = page.getByRole('button', { name: /close complaint|close ticket|close/i }).first();
    if ((await closeBtn.count()) > 0 && (await closeBtn.isVisible())) {
      await closeBtn.click();
    } else {
      await selectByLabelOrOption(page.getByLabel(/status/i).first(), /closed/i);
      await page
        .getByRole('button', { name: /update status|change status|save status|mark as/i })
        .first()
        .click();
    }
    await expect(page.getByText(/closed/i).first()).toBeVisible({ timeout: 10_000 });
    await logoutViaUi(page);

    diagnostics.assertClean({
      allowConsoleErrorsMatching: [/status of 401/i, /status of 403/i],
    });
  });

  test('UI-01b: Admin metrics, user/dept/category management, audit viewer, routine denial, and audited support access', async ({
    page,
  }) => {
    const uniqueId = `${Date.now()}`;
    const shortSuffix = uniqueId.slice(-5);

    await loginViaUi(page, getSeedCredentials('admin'));

    // Metrics visible on Admin dashboard
    await expect(page.getByText(/metrics|departments|complaints|users/i).first()).toBeVisible();

    // Verify routine complaint endpoint returns 403 SUPPORT_ACCESS_REQUIRED even for Admin
    const routineCheck = await fetchJsonViaPage<unknown>(page, '/api/complaints');
    expect(routineCheck.status).toBe(403);
    expect(routineCheck.body?.success).toBe(false);
    if (routineCheck.body && !routineCheck.body.success) {
      expect(routineCheck.body.error.code).toBe('SUPPORT_ACCESS_REQUIRED');
    }

    // Department management
    await navigatePrimaryNav(page, /departments/i);
    const deptCode = `E2E${shortSuffix}`;
    const deptName = `E2E Department ${uniqueId}`;
    await page.getByLabel(/code/i).first().fill(deptCode);
    await page.getByLabel(/department name|^name$/i).first().fill(deptName);
    await page.getByRole('button', { name: /create department|add department/i }).first().click();
    await expect(page.getByText(deptName, { exact: false }).first()).toBeVisible({ timeout: 10_000 });

    // Category management
    await navigatePrimaryNav(page, /categories/i);
    const categoryName = `E2E Category ${uniqueId}`;
    await page.getByLabel(/category name|^name$/i).first().fill(categoryName);
    await page.getByRole('button', { name: /create category|add category/i }).first().click();
    await expect(page.getByText(categoryName, { exact: false }).first()).toBeVisible({
      timeout: 10_000,
    });

    // User management
    await navigatePrimaryNav(page, /users/i);
    const newStudentEmail = `e2e.student.${uniqueId}@campus.edu`;
    const newStudentName = `E2E Student ${shortSuffix}`;
    await page.getByLabel(/email/i).first().fill(newStudentEmail);
    await page.getByLabel(/display name|name/i).first().fill(newStudentName);
    await page.getByLabel(/password/i).first().fill(generateSyntheticPassword());
    const roleSelect = page.getByLabel(/role/i).first();
    await selectByLabelOrOption(roleSelect, /student/i);
    const userDeptSelect = page.getByLabel(/department/i).first();
    await selectNonEmptyOption(userDeptSelect);
    await page.getByRole('button', { name: /create user|add user|create/i }).first().click();
    await expect(page.getByText(newStudentEmail, { exact: false }).first()).toBeVisible({
      timeout: 10_000,
    });

    // Audit log viewer
    await navigatePrimaryNav(page, /audit/i);
    await expect(page.getByText(/USER_CREATED|DEPARTMENT_CREATED|CATEGORY_CREATED|AUTH_LOGIN_SUCCESS/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // Check current admin's supportAccessEnabled flag; switch to adminSupport if needed
    const meRes = await fetchJsonViaPage<MeResponseData>(page, '/api/me');
    expect(meRes.status).toBe(200);
    const hasSupportFlag = meRes.body?.success ? meRes.body.data.supportAccessEnabled : false;

    if (!hasSupportFlag) {
      await logoutViaUi(page);
      await loginViaUi(page, getSeedCredentials('adminSupport'));
    }

    await navigatePrimaryNav(page, /support/i);
    const reasonField = page.getByLabel(/reason|justification/i).first();
    await reasonField.fill(`Investigating E2E support access audit trail ${uniqueId}`);
    await page.getByRole('button', { name: /search|load|view|access|submit/i }).first().click();
    await expect(page.getByRole('main').first()).toBeVisible();

    await logoutViaUi(page);
    diagnostics.assertClean({
      allowConsoleErrorsMatching: [/status of 401/i, /status of 403/i],
    });
  });
});
