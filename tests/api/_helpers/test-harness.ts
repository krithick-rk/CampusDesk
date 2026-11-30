import assert from 'node:assert/strict';
import { spawn, spawnSync, type ChildProcess } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import {
  UUID_V4_REGEX,
  type ApiErrorResponse,
  type ApiResponse,
  type ApiSuccessResponse,
  type CategoryDto,
  type CategorySummaryDto,
  type DepartmentDto,
  type DepartmentSummaryDto,
  type LoginResponseData,
  type UserDto,
  type UserRole,
} from '@campusdesk/shared';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

export const SESSION_COOKIE_NAME = 'campusdesk_session';

export interface ApiCallResult<T = unknown> {
  status: number;
  headers: Headers;
  setCookies: string[];
  rawText: string;
  json: ApiResponse<T> | null;
}

export interface ApiRequestOptions {
  method?: string;
  body?: unknown;
  rawBody?: string;
  headers?: Record<string, string>;
  cookie?: string | null;
  csrfToken?: string | null;
  origin?: string | null;
  referer?: string | null;
  contentType?: string | null;
}

export interface SeededAccountRef {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
  departmentId: string | null;
  isActive: boolean;
  supportAccessEnabled: boolean;
}

export interface TestFixtures {
  departments: {
    cse: DepartmentSummaryDto;
    ece: DepartmentSummaryDto;
  };
  categories: {
    primary: CategorySummaryDto;
    secondary: CategorySummaryDto;
  };
  users: {
    adminRoutine: SeededAccountRef;
    adminSupport: SeededAccountRef;
    hodCse: SeededAccountRef;
    hodEce: SeededAccountRef;
    facultyCse1: SeededAccountRef;
    facultyCse2: SeededAccountRef;
    facultyCseInactive: SeededAccountRef;
    facultyEce1: SeededAccountRef;
    studentCse1: SeededAccountRef;
    studentCse2: SeededAccountRef;
    suspendedStudent: SeededAccountRef;
  };
  passwords: Record<string, string>;
}

export interface DbUserRow {
  id: string;
  email: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  department_id: string | null;
  is_active: number;
  support_access_enabled: number;
  failed_login_attempts: number;
  lockout_until: string | null;
  created_at: string;
  updated_at: string;
}

export interface DbSessionRow {
  id: string;
  token_hash: string;
  csrf_secret: string;
  user_id: string;
  created_at: string;
  last_seen_at: string;
  expires_at: string;
  revoked_at: string | null;
}

export interface DbAuditEventRow {
  id: string;
  actor_user_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  request_id: string;
  outcome: 'SUCCESS' | 'DENIED' | 'FAILURE';
  metadata_minimized: string | null;
  created_at: string;
}

export interface DbNotificationRow {
  id: string;
  user_id: string;
  type: string;
  resource_id: string;
  message: string;
  read_at: string | null;
  created_at: string;
}

export function assertDefined<T>(value: T | null | undefined, message: string): T {
  assert.ok(value !== null && value !== undefined, message);
  return value;
}

export function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

export function assertSuccessEnvelope<T>(
  res: ApiCallResult<T>,
  expectedStatus: number,
  context?: string,
): ApiSuccessResponse<T> {
  const prefix = context ? `${context}: ` : '';
  assert.equal(
    res.status,
    expectedStatus,
    `${prefix}Expected HTTP ${expectedStatus}, got ${res.status}. Body: ${res.rawText}`,
  );
  assert.ok(res.json !== null, `${prefix}Expected JSON body, got: ${res.rawText}`);
  assert.equal(
    res.json.success,
    true,
    `${prefix}Expected success:true, got error: ${res.rawText}`,
  );
  assert.match(res.json.meta.requestId, UUID_V4_REGEX, `${prefix}meta.requestId must be UUIDv4`);
  assert.ok(!Number.isNaN(Date.parse(res.json.meta.timestamp)), `${prefix}meta.timestamp must be ISO8601`);
  const headerReqId = res.headers.get('x-request-id');
  assert.equal(
    headerReqId,
    res.json.meta.requestId,
    `${prefix}X-Request-Id header must match meta.requestId`,
  );
  return res.json;
}

export function assertErrorEnvelope(
  res: ApiCallResult<unknown>,
  expectedStatus: number,
  expectedCode: string,
  context?: string,
): ApiErrorResponse {
  const prefix = context ? `${context}: ` : '';
  assert.equal(
    res.status,
    expectedStatus,
    `${prefix}Expected HTTP ${expectedStatus}, got ${res.status}. Body: ${res.rawText}`,
  );
  assert.ok(res.json !== null, `${prefix}Expected JSON error body, got: ${res.rawText}`);
  assert.equal(
    res.json.success,
    false,
    `${prefix}Expected success:false, got: ${res.rawText}`,
  );
  assert.equal(
    res.json.error.code,
    expectedCode,
    `${prefix}Expected error.code=${expectedCode}, got ${res.json.error.code}. Body: ${res.rawText}`,
  );
  assert.ok(
    typeof res.json.error.message === 'string' && res.json.error.message.length > 0,
    `${prefix}error.message must be non-empty`,
  );
  assert.match(res.json.meta.requestId, UUID_V4_REGEX, `${prefix}meta.requestId must be UUIDv4`);
  assert.ok(!Number.isNaN(Date.parse(res.json.meta.timestamp)), `${prefix}meta.timestamp must be ISO8601`);
  const headerReqId = res.headers.get('x-request-id');
  assert.equal(
    headerReqId,
    res.json.meta.requestId,
    `${prefix}X-Request-Id header must match meta.requestId`,
  );
  return res.json;
}

export function extractSessionCookiePair(setCookies: string[]): {
  rawToken: string;
  cookieHeader: string;
  setCookieLine: string;
} | null {
  for (const line of setCookies) {
    const match = new RegExp(`^${SESSION_COOKIE_NAME}=([^;]*)`).exec(line);
    if (match) {
      const rawToken = match[1] ?? '';
      return {
        rawToken,
        cookieHeader: `${SESSION_COOKIE_NAME}=${rawToken}`,
        setCookieLine: line,
      };
    }
  }
  return null;
}

async function allocateEphemeralPort(): Promise<number> {
  return await new Promise<number>((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close(() => reject(new Error('Failed to allocate ephemeral port on 127.0.0.1')));
        return;
      }
      const { port } = addr;
      srv.close((closeErr) => {
        if (closeErr) {
          reject(closeErr);
          return;
        }
        resolve(port);
      });
    });
  });
}

function runTsxScript(scriptRelPath: string, env: NodeJS.ProcessEnv): void {
  const scriptAbsPath = path.resolve(REPO_ROOT, scriptRelPath);
  const result = spawnSync(process.execPath, ['--import', 'tsx', scriptAbsPath], {
    cwd: REPO_ROOT,
    env,
    encoding: 'utf8',
    timeout: 30_000,
  });

  if (result.error) {
    throw new Error(`Failed executing ${scriptRelPath}: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(
      `${scriptRelPath} exited with status ${result.status}.\nSTDOUT:\n${result.stdout}\nSTDERR:\n${result.stderr}`,
    );
  }
}

export class SessionClient {
  public cookieHeader: string | null = null;
  public rawToken: string | null = null;
  public csrfToken: string | null = null;
  public user: LoginResponseData['user'] | null = null;

  constructor(private readonly harness: ApiTestHarness) {}

  public async login(email: string, password: string): Promise<ApiCallResult<LoginResponseData>> {
    const res = await this.harness.apiRequest<LoginResponseData>('/api/auth/login', {
      method: 'POST',
      body: { email, password },
      cookie: this.cookieHeader,
      origin: this.harness.baseUrl,
    });

    const cookie = extractSessionCookiePair(res.setCookies);
    if (res.status === 200 && res.json?.success) {
      if (cookie) {
        this.cookieHeader = cookie.cookieHeader;
        this.rawToken = cookie.rawToken;
      }
      this.csrfToken = res.json.data.csrfToken;
      this.user = res.json.data.user;
    }

    return res;
  }

  public async request<T = unknown>(
    routePath: string,
    options: ApiRequestOptions = {},
  ): Promise<ApiCallResult<T>> {
    const method = (options.method ?? 'GET').toUpperCase();
    const isMutation = method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS';

    return await this.harness.apiRequest<T>(routePath, {
      ...options,
      method,
      cookie: options.cookie !== undefined ? options.cookie : this.cookieHeader,
      csrfToken:
        options.csrfToken !== undefined
          ? options.csrfToken
          : isMutation
            ? this.csrfToken
            : null,
      origin:
        options.origin !== undefined
          ? options.origin
          : isMutation
            ? this.harness.baseUrl
            : null,
    });
  }
}

export class ApiTestHarness {
  public readonly baseUrl: string;
  public readonly dbPath: string | null;
  public readonly seedPassword: string;
  public readonly secureSecret: string;
  public readonly allowedOrigins: string[];

  private readonly tempDir: string | null;
  private readonly serverProcess: ChildProcess | null;
  private dbConnection: Database.Database | null = null;
  private serverStdout = '';
  private serverStderr = '';
  private cachedFixtures: TestFixtures | null = null;

  private constructor(params: {
    baseUrl: string;
    dbPath: string | null;
    tempDir: string | null;
    serverProcess: ChildProcess | null;
    seedPassword: string;
    secureSecret: string;
    allowedOrigins: string[];
  }) {
    this.baseUrl = params.baseUrl;
    this.dbPath = params.dbPath;
    this.tempDir = params.tempDir;
    this.serverProcess = params.serverProcess;
    this.seedPassword = params.seedPassword;
    this.secureSecret = params.secureSecret;
    this.allowedOrigins = params.allowedOrigins;
  }

  public static async start(options?: {
    allowedOrigins?: string[];
  }): Promise<ApiTestHarness> {
    const seedPassword =
      process.env.CAMPUSDESK_SEED_PASSWORD ??
      `CdTest#${crypto.randomBytes(8).toString('hex')}1aA!`;
    const secureSecret =
      process.env.CAMPUSDESK_SECURE_SECRET ?? crypto.randomBytes(32).toString('hex');

    const externalBaseUrl = process.env.CAMPUSDESK_TEST_BASE_URL?.trim();
    if (externalBaseUrl) {
      const normalized = externalBaseUrl.replace(/\/+$/, '');
      const externalDbPath = process.env.CAMPUSDESK_SECURE_DB_PATH
        ? path.resolve(REPO_ROOT, process.env.CAMPUSDESK_SECURE_DB_PATH)
        : null;
      return new ApiTestHarness({
        baseUrl: normalized,
        dbPath: externalDbPath && fs.existsSync(externalDbPath) ? externalDbPath : null,
        tempDir: null,
        serverProcess: null,
        seedPassword,
        secureSecret,
        allowedOrigins: options?.allowedOrigins ?? [normalized, 'http://127.0.0.1:5173', 'http://127.0.0.1:4000'],
      });
    }

    const port = await allocateEphemeralPort();
    const baseUrl = `http://127.0.0.1:${port}`;
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusdesk-api-test-'));
    const dbPath = path.join(tempDir, 'campusdesk-secure.db');
    const allowedOrigins = options?.allowedOrigins ?? [
      baseUrl,
      'http://127.0.0.1:5173',
      'http://127.0.0.1:4000',
    ];

    const childEnv: NodeJS.ProcessEnv = {
      ...process.env,
      HOST: '127.0.0.1',
      PORT: String(port),
      NODE_ENV: 'test',
      CAMPUSDESK_LAB_MODE: 'false',
      CAMPUSDESK_TLS: 'false',
      CAMPUSDESK_SECURE_DB_PATH: dbPath,
      CAMPUSDESK_SECURE_SECRET: secureSecret,
      CAMPUSDESK_SEED_PASSWORD: seedPassword,
      ALLOWED_ORIGINS: allowedOrigins.join(','),
    };

    try {
      runTsxScript('database/migrate.ts', childEnv);
      runTsxScript('database/seeds/seed-secure.ts', childEnv);
    } catch (err) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      throw err;
    }

    const serverScript = path.resolve(REPO_ROOT, 'apps/api/src/server.ts');
    const serverProcess = spawn(process.execPath, ['--import', 'tsx', serverScript], {
      cwd: REPO_ROOT,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const harness = new ApiTestHarness({
      baseUrl,
      dbPath,
      tempDir,
      serverProcess,
      seedPassword,
      secureSecret,
      allowedOrigins,
    });

    serverProcess.stdout?.on('data', (chunk: Buffer) => {
      harness.serverStdout += chunk.toString('utf8');
    });
    serverProcess.stderr?.on('data', (chunk: Buffer) => {
      harness.serverStderr += chunk.toString('utf8');
    });

    await harness.waitForHealthy();
    return harness;
  }

  private async waitForHealthy(): Promise<void> {
    const deadline = Date.now() + 15_000;
    while (Date.now() < deadline) {
      if (this.serverProcess && this.serverProcess.exitCode !== null) {
        throw new Error(
          `Isolated API server exited early with code ${this.serverProcess.exitCode}.\nSTDOUT:\n${this.serverStdout}\nSTDERR:\n${this.serverStderr}`,
        );
      }

      try {
        const res = await fetch(`${this.baseUrl}/api/health`);
        if (res.ok) {
          return;
        }
      } catch {
        // Server still starting
      }

      await new Promise((resolve) => setTimeout(resolve, 50));
    }

    await this.close();
    throw new Error(
      `Timed out waiting for ${this.baseUrl}/api/health.\nSTDOUT:\n${this.serverStdout}\nSTDERR:\n${this.serverStderr}`,
    );
  }

  public getDb(): Database.Database {
    if (!this.dbPath) {
      throw new Error('Direct SQLite DB inspection is unavailable without local CAMPUSDESK_SECURE_DB_PATH.');
    }
    if (!this.dbConnection) {
      const db = new Database(this.dbPath);
      db.pragma('journal_mode = WAL');
      db.pragma('foreign_keys = ON');
      db.pragma('busy_timeout = 5000');
      this.dbConnection = db;
    }
    return this.dbConnection;
  }

  public async apiRequest<T = unknown>(
    routePath: string,
    options: ApiRequestOptions = {},
  ): Promise<ApiCallResult<T>> {
    const method = (options.method ?? 'GET').toUpperCase();
    const url = routePath.startsWith('http') ? routePath : `${this.baseUrl}${routePath}`;
    const headers: Record<string, string> = { ...(options.headers ?? {}) };

    if (options.cookie) {
      headers['Cookie'] = options.cookie;
    }
    if (options.csrfToken) {
      headers['X-CSRF-Token'] = options.csrfToken;
    }
    if (options.origin) {
      headers['Origin'] = options.origin;
    }
    if (options.referer) {
      headers['Referer'] = options.referer;
    }

    let requestBody: string | undefined;
    if (options.rawBody !== undefined) {
      requestBody = options.rawBody;
      if (options.contentType !== null) {
        headers['Content-Type'] = options.contentType ?? headers['Content-Type'] ?? 'application/json';
      }
    } else if (options.body !== undefined) {
      requestBody = JSON.stringify(options.body);
      if (options.contentType !== null) {
        headers['Content-Type'] = options.contentType ?? headers['Content-Type'] ?? 'application/json';
      }
    }

    const response = await fetch(url, {
      method,
      headers,
      body: requestBody,
      redirect: 'manual',
    });

    const rawText = await response.text();
    let json: ApiResponse<T> | null = null;
    if (rawText.length > 0) {
      try {
        json = JSON.parse(rawText) as ApiResponse<T>;
      } catch {
        json = null;
      }
    }

    const setCookies =
      typeof response.headers.getSetCookie === 'function'
        ? response.headers.getSetCookie()
        : (() => {
            const single = response.headers.get('set-cookie');
            return single ? [single] : [];
          })();

    return {
      status: response.status,
      headers: response.headers,
      setCookies,
      rawText,
      json,
    };
  }

  public async loginAs(email: string, password = this.seedPassword): Promise<SessionClient> {
    const client = new SessionClient(this);
    const res = await client.login(email, password);
    assertSuccessEnvelope(res, 200, `loginAs(${email})`);
    return client;
  }

  /**
   * Discovers seeded departments/categories/users and ensures isolated deterministic
   * synthetic test fixtures exist across 2 departments (CSE & ECE) and all required roles
   * using real Admin REST API endpoints rather than guessing seed UUIDs.
   */
  public async ensureFixtures(): Promise<TestFixtures> {
    if (this.cachedFixtures) {
      return this.cachedFixtures;
    }

    const adminEmail = this.discoverSeedAdminEmail();
    const bootstrapAdmin = await this.loginAs(adminEmail, this.seedPassword);

    // Discover active departments via authenticated endpoint and admin directory
    const deptListRes = await bootstrapAdmin.request<{ items: DepartmentDto[] }>('/api/admin/departments');
    const deptList = assertSuccessEnvelope(deptListRes, 200, 'ensureFixtures GET /api/admin/departments').data.items;

    const cseDept = await this.ensureDepartment(bootstrapAdmin, deptList, 'CSE', 'Computer Science & Engineering');
    const eceDept = await this.ensureDepartment(bootstrapAdmin, deptList, 'ECE', 'Electronics & Communication Engineering');

    // Verify public-authenticated /api/departments & /api/categories discovery
    const activeDeptsRes = await bootstrapAdmin.request<{ items: DepartmentSummaryDto[] }>('/api/departments');
    assertSuccessEnvelope(activeDeptsRes, 200, 'GET /api/departments');

    const catListRes = await bootstrapAdmin.request<{ items: CategoryDto[] }>('/api/admin/categories');
    const catList = assertSuccessEnvelope(catListRes, 200, 'ensureFixtures GET /api/admin/categories').data.items;

    const primaryCat = await this.ensureCategory(bootstrapAdmin, catList, 'IT Support');
    const secondaryCat = await this.ensureCategory(bootstrapAdmin, catList, 'Academic Services');

    const activeCatsRes = await bootstrapAdmin.request<{ items: CategorySummaryDto[] }>('/api/categories');
    assertSuccessEnvelope(activeCatsRes, 200, 'GET /api/categories');

    const usersRes = await bootstrapAdmin.request<{ items: UserDto[] }>('/api/admin/users?limit=100');
    const existingUsers = assertSuccessEnvelope(usersRes, 200, 'ensureFixtures GET /api/admin/users').data.items;

    const passwords: Record<string, string> = {};
    const fixturePass = this.seedPassword;

    const ensureUser = async (spec: {
      match?: (u: UserDto) => boolean;
      email: string;
      displayName: string;
      role: UserRole;
      departmentId: string | null;
      isActive: boolean;
      supportAccessEnabled: boolean;
    }): Promise<SeededAccountRef> => {
      const found =
        (spec.match ? existingUsers.find(spec.match) : undefined) ??
        existingUsers.find((u) => u.email === spec.email);

      if (found) {
        passwords[found.email] = fixturePass;
        return {
          id: found.id,
          email: found.email,
          displayName: found.displayName,
          role: found.role,
          departmentId: found.departmentId,
          isActive: found.isActive,
          supportAccessEnabled: found.supportAccessEnabled,
        };
      }

      const createRes = await bootstrapAdmin.request<UserDto>('/api/admin/users', {
        method: 'POST',
        body: {
          email: spec.email,
          displayName: spec.displayName,
          password: fixturePass,
          role: spec.role,
          departmentId: spec.departmentId,
          supportAccessEnabled: spec.supportAccessEnabled,
        },
      });
      let created = assertSuccessEnvelope(createRes, 201, `create fixture user ${spec.email}`).data;

      if (!spec.isActive && created.isActive) {
        const patchRes = await bootstrapAdmin.request<UserDto>(`/api/admin/users/${created.id}`, {
          method: 'PATCH',
          body: { isActive: false },
        });
        created = assertSuccessEnvelope(patchRes, 200, `deactivate fixture user ${spec.email}`).data;
      }

      existingUsers.push(created);
      passwords[created.email] = fixturePass;
      return {
        id: created.id,
        email: created.email,
        displayName: created.displayName,
        role: created.role,
        departmentId: created.departmentId,
        isActive: created.isActive,
        supportAccessEnabled: created.supportAccessEnabled,
      };
    };

    const suffix = crypto.randomBytes(3).toString('hex');

    const adminRoutine = await ensureUser({
      match: (u) => u.role === 'admin' && u.isActive && !u.supportAccessEnabled,
      email: `admin.routine.${suffix}@campus.edu`,
      displayName: 'Routine Admin Fixture',
      role: 'admin',
      departmentId: null,
      isActive: true,
      supportAccessEnabled: false,
    });

    const adminSupport = await ensureUser({
      match: (u) => u.role === 'admin' && u.isActive && u.supportAccessEnabled,
      email: `admin.support.${suffix}@campus.edu`,
      displayName: 'Support Admin Fixture',
      role: 'admin',
      departmentId: null,
      isActive: true,
      supportAccessEnabled: true,
    });

    const hodCse = await ensureUser({
      match: (u) => u.role === 'hod' && u.isActive && u.departmentId === cseDept.id,
      email: `hod.cse.${suffix}@campus.edu`,
      displayName: 'HOD CSE Fixture',
      role: 'hod',
      departmentId: cseDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const hodEce = await ensureUser({
      match: (u) => u.role === 'hod' && u.isActive && u.departmentId === eceDept.id,
      email: `hod.ece.${suffix}@campus.edu`,
      displayName: 'HOD ECE Fixture',
      role: 'hod',
      departmentId: eceDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const facultyCse1 = await ensureUser({
      match: (u) => u.role === 'faculty' && u.isActive && u.departmentId === cseDept.id,
      email: `faculty.cse1.${suffix}@campus.edu`,
      displayName: 'Faculty CSE One',
      role: 'faculty',
      departmentId: cseDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const facultyCse2 = await ensureUser({
      match: (u) =>
        u.role === 'faculty' &&
        u.isActive &&
        u.departmentId === cseDept.id &&
        u.id !== facultyCse1.id,
      email: `faculty.cse2.${suffix}@campus.edu`,
      displayName: 'Faculty CSE Two',
      role: 'faculty',
      departmentId: cseDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const facultyCseInactive = await ensureUser({
      match: (u) => u.role === 'faculty' && !u.isActive && u.departmentId === cseDept.id,
      email: `faculty.cse.inactive.${suffix}@campus.edu`,
      displayName: 'Faculty CSE Inactive',
      role: 'faculty',
      departmentId: cseDept.id,
      isActive: false,
      supportAccessEnabled: false,
    });

    const facultyEce1 = await ensureUser({
      match: (u) => u.role === 'faculty' && u.isActive && u.departmentId === eceDept.id,
      email: `faculty.ece1.${suffix}@campus.edu`,
      displayName: 'Faculty ECE One',
      role: 'faculty',
      departmentId: eceDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const studentCse1 = await ensureUser({
      match: (u) => u.role === 'student' && u.isActive && u.departmentId === cseDept.id,
      email: `student.cse1.${suffix}@campus.edu`,
      displayName: 'Student CSE One',
      role: 'student',
      departmentId: cseDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const studentCse2 = await ensureUser({
      match: (u) =>
        u.role === 'student' &&
        u.isActive &&
        u.departmentId === cseDept.id &&
        u.id !== studentCse1.id,
      email: `student.cse2.${suffix}@campus.edu`,
      displayName: 'Student CSE Two',
      role: 'student',
      departmentId: cseDept.id,
      isActive: true,
      supportAccessEnabled: false,
    });

    const suspendedStudent = await ensureUser({
      match: (u) => u.role === 'student' && !u.isActive,
      email: `student.suspended.${suffix}@campus.edu`,
      displayName: 'Student Suspended',
      role: 'student',
      departmentId: cseDept.id,
      isActive: false,
      supportAccessEnabled: false,
    });

    this.cachedFixtures = {
      departments: {
        cse: { id: cseDept.id, code: cseDept.code, name: cseDept.name },
        ece: { id: eceDept.id, code: eceDept.code, name: eceDept.name },
      },
      categories: {
        primary: { id: primaryCat.id, name: primaryCat.name },
        secondary: { id: secondaryCat.id, name: secondaryCat.name },
      },
      users: {
        adminRoutine,
        adminSupport,
        hodCse,
        hodEce,
        facultyCse1,
        facultyCse2,
        facultyCseInactive,
        facultyEce1,
        studentCse1,
        studentCse2,
        suspendedStudent,
      },
      passwords,
    };

    return this.cachedFixtures;
  }

  private discoverSeedAdminEmail(): string {
    if (this.dbPath) {
      const db = this.getDb();
      const row = db
        .prepare(
          "SELECT email FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY support_access_enabled ASC, created_at ASC LIMIT 1",
        )
        .get() as { email: string } | undefined;
      if (row) {
        return row.email;
      }
    }
    return process.env.CAMPUSDESK_TEST_ADMIN_EMAIL ?? 'admin@campus.edu';
  }

  private async ensureDepartment(
    adminClient: SessionClient,
    existing: DepartmentDto[],
    preferredCode: string,
    preferredName: string,
  ): Promise<DepartmentDto> {
    const activeMatch = existing.find((d) => d.code === preferredCode && d.isActive);
    if (activeMatch) {
      return activeMatch;
    }
    const anyByCode = existing.find((d) => d.code === preferredCode);
    if (anyByCode) {
      const patchRes = await adminClient.request<DepartmentDto>(`/api/admin/departments/${anyByCode.id}`, {
        method: 'PATCH',
        body: { isActive: true },
      });
      return assertSuccessEnvelope(patchRes, 200, `reactivate department ${preferredCode}`).data;
    }

    const createRes = await adminClient.request<DepartmentDto>('/api/admin/departments', {
      method: 'POST',
      body: { code: preferredCode, name: preferredName },
    });
    const created = assertSuccessEnvelope(createRes, 201, `create department ${preferredCode}`).data;
    existing.push(created);
    return created;
  }

  private async ensureCategory(
    adminClient: SessionClient,
    existing: CategoryDto[],
    preferredName: string,
  ): Promise<CategoryDto> {
    const activeMatch = existing.find((c) => c.name === preferredName && c.isActive);
    if (activeMatch) {
      return activeMatch;
    }
    const anyByName = existing.find((c) => c.name === preferredName);
    if (anyByName) {
      const patchRes = await adminClient.request<CategoryDto>(`/api/admin/categories/${anyByName.id}`, {
        method: 'PATCH',
        body: { isActive: true },
      });
      return assertSuccessEnvelope(patchRes, 200, `reactivate category ${preferredName}`).data;
    }

    const createRes = await adminClient.request<CategoryDto>('/api/admin/categories', {
      method: 'POST',
      body: { name: preferredName },
    });
    const created = assertSuccessEnvelope(createRes, 201, `create category ${preferredName}`).data;
    existing.push(created);
    return created;
  }

  public async close(): Promise<void> {
    if (this.dbConnection) {
      try {
        this.dbConnection.close();
      } catch {
        // ignore close errors
      }
      this.dbConnection = null;
    }

    if (this.serverProcess && this.serverProcess.exitCode === null) {
      await new Promise<void>((resolve) => {
        const proc = this.serverProcess!;
        const timer = setTimeout(() => {
          try {
            proc.kill('SIGKILL');
          } catch {
            // ignore
          }
          resolve();
        }, 3000);
        proc.once('exit', () => {
          clearTimeout(timer);
          resolve();
        });
        try {
          proc.kill('SIGTERM');
        } catch {
          clearTimeout(timer);
          resolve();
        }
      });
    }

    if (this.tempDir) {
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          fs.rmSync(this.tempDir, { recursive: true, force: true });
          break;
        } catch {
          await new Promise((resolve) => setTimeout(resolve, 100));
        }
      }
    }
  }
}
