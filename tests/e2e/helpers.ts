import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';
import type { ApiResponse } from '@campusdesk/shared';

export type RoleKey = 'student' | 'faculty' | 'hod' | 'admin' | 'adminSupport';

export interface TestCredentials {
  role: RoleKey;
  email: string;
  password: string;
}

export interface RuntimeDiagnostics {
  readonly consoleErrors: string[];
  readonly pageErrors: string[];
  readonly serverErrors: string[];
  assertClean: (options?: { allowConsoleErrorsMatching?: readonly RegExp[] }) => void;
  dispose: () => void;
}

const DEFAULT_ROLE_EMAILS: Readonly<Record<RoleKey, string>> = {
  student: 'student1@campus.edu',
  faculty: 'faculty1@campus.edu',
  hod: 'hod.cse@campus.edu',
  admin: 'admin@campus.edu',
  adminSupport: 'admin.support@campus.edu',
};

const ROLE_EMAIL_ENV_KEYS: Readonly<Record<RoleKey, string>> = {
  student: 'CAMPUSDESK_E2E_STUDENT_EMAIL',
  faculty: 'CAMPUSDESK_E2E_FACULTY_EMAIL',
  hod: 'CAMPUSDESK_E2E_HOD_EMAIL',
  admin: 'CAMPUSDESK_E2E_ADMIN_EMAIL',
  adminSupport: 'CAMPUSDESK_E2E_ADMIN_SUPPORT_EMAIL',
};

const ROLE_PASSWORD_ENV_KEYS: Readonly<Record<RoleKey, string>> = {
  student: 'CAMPUSDESK_E2E_STUDENT_PASSWORD',
  faculty: 'CAMPUSDESK_E2E_FACULTY_PASSWORD',
  hod: 'CAMPUSDESK_E2E_HOD_PASSWORD',
  admin: 'CAMPUSDESK_E2E_ADMIN_PASSWORD',
  adminSupport: 'CAMPUSDESK_E2E_ADMIN_SUPPORT_PASSWORD',
};

function parseDotEnvFile(): ReadonlyMap<string, string> {
  const result = new Map<string, string>();
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) {
    return result;
  }

  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) {
      continue;
    }
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIndex).trim();
    let value = trimmed.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key) {
      result.set(key, value);
    }
  }
  return result;
}

export function readEnvValue(key: string): string | undefined {
  const fromProcess = process.env[key];
  if (fromProcess !== undefined && fromProcess !== '') {
    return fromProcess;
  }
  const dotEnvValues = parseDotEnvFile();
  const fromDotEnv = dotEnvValues.get(key);
  return fromDotEnv !== undefined && fromDotEnv !== '' ? fromDotEnv : undefined;
}

export function getBaseUrl(): string {
  return readEnvValue('CAMPUSDESK_E2E_BASE_URL') ?? 'http://127.0.0.1:5173';
}

export function getApiBaseUrl(): string {
  return readEnvValue('CAMPUSDESK_API_BASE_URL') ?? 'http://127.0.0.1:4000';
}

export function getHttpsBaseUrl(): string {
  return readEnvValue('CAMPUSDESK_HTTPS_URL') ?? 'https://127.0.0.1:4443';
}

export function getSeedPassword(): string {
  const password = readEnvValue('CAMPUSDESK_SEED_PASSWORD');
  if (!password) {
    throw new Error(
      'CAMPUSDESK_SEED_PASSWORD must be set in the environment or .env to execute CampusDesk E2E tests.',
    );
  }
  return password;
}

export function getSeedCredentials(role: RoleKey): TestCredentials {
  const emailEnvKey = ROLE_EMAIL_ENV_KEYS[role];
  const passwordEnvKey = ROLE_PASSWORD_ENV_KEYS[role];
  const email = readEnvValue(emailEnvKey) ?? DEFAULT_ROLE_EMAILS[role];
  const password = readEnvValue(passwordEnvKey) ?? getSeedPassword();
  return {
    role,
    email,
    password,
  };
}

/**
 * Generates an ephemeral high-entropy synthetic password at runtime
 * satisfying CampusDesk's 12+ character complexity policy without
 * embedding any static password literal in test source code.
 */
export function generateSyntheticPassword(): string {
  const suffix = crypto.randomBytes(8).toString('hex');
  return `CdTest-${suffix}-9!Aa`;
}

export function attachRuntimeDiagnostics(page: Page): RuntimeDiagnostics {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const serverErrors: string[] = [];

  const onConsole = (msg: { type: () => string; text: () => string }): void => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  };

  const onPageError = (err: Error): void => {
    pageErrors.push(err.message || String(err));
  };

  const onResponse = (response: { status: () => number; url: () => string }): void => {
    if (response.status() >= 500) {
      serverErrors.push(`${response.status()} ${response.url()}`);
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);

  return {
    consoleErrors,
    pageErrors,
    serverErrors,
    assertClean(options) {
      const allowed = options?.allowConsoleErrorsMatching ?? [];
      const unexpectedConsoleErrors = consoleErrors.filter(
        (entry) => !allowed.some((pattern) => pattern.test(entry)),
      );
      expect(
        unexpectedConsoleErrors,
        `Unexpected console.error messages: ${unexpectedConsoleErrors.join(' | ')}`,
      ).toEqual([]);
      expect(
        pageErrors,
        `Uncaught pageerror events: ${pageErrors.join(' | ')}`,
      ).toEqual([]);
      expect(
        serverErrors,
        `Unexpected 5xx responses: ${serverErrors.join(' | ')}`,
      ).toEqual([]);
    },
    dispose() {
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
      page.off('response', onResponse);
    },
  };
}

export function getEmailInput(page: Page): Locator {
  return page
    .getByLabel(/email/i)
    .or(page.getByRole('textbox', { name: /email/i }))
    .or(page.getByPlaceholder(/email/i))
    .first();
}

export function getPasswordInput(page: Page): Locator {
  return page
    .getByLabel(/password/i)
    .or(page.getByPlaceholder(/password/i))
    .first();
}

export function getLoginSubmitButton(page: Page): Locator {
  return page.getByRole('button', { name: /sign in|log in|login|submit/i }).first();
}

export function getLogoutButton(page: Page): Locator {
  return page
    .getByRole('button', { name: /log ?out|sign ?out/i })
    .or(page.getByRole('link', { name: /log ?out|sign ?out/i }))
    .first();
}

export async function loginViaUi(
  page: Page,
  creds: TestCredentials,
  options?: { baseUrl?: string },
): Promise<void> {
  const targetUrl = options?.baseUrl ? `${options.baseUrl.replace(/\/$/, '')}/` : `${getBaseUrl().replace(/\/$/, '')}/`;
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded' });

  const emailInput = getEmailInput(page);
  const logoutBtn = getLogoutButton(page);

  await Promise.race([
    emailInput.waitFor({ state: 'visible', timeout: 10_000 }),
    logoutBtn.waitFor({ state: 'visible', timeout: 10_000 }),
  ]);

  if (await logoutBtn.isVisible()) {
    await logoutBtn.click();
    await expect(emailInput).toBeVisible();
  }

  await emailInput.fill(creds.email);
  await getPasswordInput(page).fill(creds.password);
  await getLoginSubmitButton(page).click();

  await expect(logoutBtn).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('main').first()).toBeVisible();
}

export async function logoutViaUi(page: Page): Promise<void> {
  const logoutBtn = getLogoutButton(page);
  await expect(logoutBtn).toBeVisible();
  await logoutBtn.click();
  await expect(getEmailInput(page)).toBeVisible({ timeout: 10_000 });
}

export async function navigatePrimaryNav(page: Page, labelPattern: RegExp): Promise<void> {
  const nav = page.getByRole('navigation').first();
  const navTarget = nav
    .getByRole('link', { name: labelPattern })
    .or(nav.getByRole('button', { name: labelPattern }))
    .or(nav.getByRole('tab', { name: labelPattern }))
    .or(page.getByRole('link', { name: labelPattern }))
    .or(page.getByRole('tab', { name: labelPattern }))
    .or(page.getByRole('button', { name: labelPattern }))
    .first();

  await expect(navTarget).toBeVisible();
  await navTarget.click();
}

export async function selectNonEmptyOption(
  selectLocator: Locator,
  preferredPattern?: RegExp,
): Promise<string> {
  await expect(selectLocator).toBeVisible();
  const options = await selectLocator.locator('option').evaluateAll((els) =>
    els.map((el) => {
      const opt = el as HTMLOptionElement;
      return {
        value: opt.value,
        label: (opt.textContent ?? '').trim(),
        disabled: opt.disabled,
      };
    }),
  );

  const nonEmpty = options.filter((opt) => opt.value !== '' && !opt.disabled);
  if (nonEmpty.length === 0) {
    throw new Error('Expected at least one selectable non-empty <option> element.');
  }

  const chosen =
    (preferredPattern
      ? nonEmpty.find(
          (opt) => preferredPattern.test(opt.label) || preferredPattern.test(opt.value),
        )
      : undefined) ?? nonEmpty[0];

  if (!chosen) {
    throw new Error('Unable to resolve a selectable option.');
  }

  await selectLocator.selectOption(chosen.value);
  return chosen.value;
}

export async function openComplaintDetail(page: Page, identifier: string): Promise<void> {
  const escaped = identifier.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(escaped, 'i');

  // If already on the complaint detail page showing this grievance in heading, return
  const heading = page.getByRole('heading').filter({ hasText: pattern }).first();
  if ((await heading.count()) > 0 && (await heading.isVisible())) {
    return;
  }

  const visibleLink = page.getByRole('link', { name: pattern }).filter({ visible: true }).first();
  if ((await visibleLink.count()) > 0 && (await visibleLink.isVisible())) {
    await visibleLink.click();
    await expect(page.getByRole('main').first()).toBeVisible();
    return;
  }

  const rowOrCard = page
    .getByRole('row')
    .filter({ hasText: pattern })
    .or(page.locator('article.card').filter({ hasText: pattern }))
    .first();
  await expect(rowOrCard).toBeVisible();

  const actionTarget = rowOrCard
    .getByRole('link', { name: pattern })
    .or(rowOrCard.getByRole('button', { name: /view|open|detail|inspect/i }))
    .filter({ visible: true })
    .first();

  if ((await actionTarget.count()) > 0 && (await actionTarget.isVisible())) {
    await actionTarget.click();
  } else {
    await rowOrCard.click();
  }

  await expect(page.getByRole('main').first()).toBeVisible();
}

export async function fetchJsonViaPage<T>(
  page: Page,
  apiPath: string,
): Promise<{ status: number; body: ApiResponse<T> | null }> {
  return page.evaluate(async (targetPath: string) => {
    const response = await fetch(targetPath, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    let parsed: ApiResponse<T> | null = null;
    try {
      parsed = (await response.json()) as ApiResponse<T>;
    } catch {
      parsed = null;
    }
    return {
      status: response.status,
      body: parsed,
    };
  }, apiPath);
}
