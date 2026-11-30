import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';

/**
 * Loads .env from cwd without overwriting already-set environment variables
 * (preserving test overrides and start:https CAMPUSDESK_TLS=true).
 */
export function loadEnvIfPresent(envFilePath: string = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(envFilePath)) {
    return;
  }

  const raw = fs.readFileSync(envFilePath, 'utf8');
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line === '' || line.startsWith('#')) {
      continue;
    }

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const key = line.slice(0, eqIndex).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) {
      continue;
    }

    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

const rawEnvSchema = z.strictObject({
  HOST: z.string().min(1, 'HOST must be set to 127.0.0.1.'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  HTTPS_PORT: z.coerce.number().int().min(1).max(65535).default(4443),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  CAMPUSDESK_LAB_MODE: z.enum(['true', 'false']).default('false'),
  CAMPUSDESK_TLS: z.enum(['true', 'false']).default('false'),
  CAMPUSDESK_SECURE_DB_PATH: z.string().trim().min(1).default('data/campusdesk-secure.db'),
  CAMPUSDESK_SECURE_SECRET: z
    .string()
    .min(32, 'CAMPUSDESK_SECURE_SECRET must be at least 32 characters.'),
  ALLOWED_ORIGINS: z.string().optional(),
  TLS_CERT_PATH: z.string().trim().min(1).default('certs/localhost.crt'),
  TLS_KEY_PATH: z.string().trim().min(1).default('certs/localhost.key'),
});

export interface ApiRuntimeConfig {
  host: '127.0.0.1';
  port: number;
  httpsPort: number;
  nodeEnv: 'development' | 'test' | 'production';
  isTls: boolean;
  dbPath: string;
  secureSecret: string;
  allowedOrigins: string[];
  tlsCertPath: string;
  tlsKeyPath: string;
}

export function parseAllowedOrigins(rawOrigins: string | undefined, isTls: boolean, httpsPort: number, port: number): string[] {
  const defaultOrigins = isTls
    ? [`https://127.0.0.1:${String(httpsPort)}`]
    : ['http://127.0.0.1:5173', `http://127.0.0.1:${String(port)}`];

  if (!rawOrigins || rawOrigins.trim() === '') {
    return defaultOrigins;
  }

  const entries = rawOrigins
    .split(',')
    .map((entry) => entry.trim())
    .filter((entry) => entry.length > 0);

  if (entries.length === 0) {
    return defaultOrigins;
  }

  for (const origin of entries) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error(`Invalid ALLOWED_ORIGINS entry: "${origin}".`);
    }
    if (parsed.origin !== origin) {
      throw new Error(`ALLOWED_ORIGINS entry must be an exact origin without path/trailing slash: "${origin}".`);
    }
  }

  return Array.from(new Set(entries));
}

/**
 * Parses and enforces fail-closed startup gates (HOST === '127.0.0.1',
 * CAMPUSDESK_LAB_MODE !== 'true', secret length >= 32, exact ALLOWED_ORIGINS).
 */
export function loadApiRuntimeConfig(sourceEnv: NodeJS.ProcessEnv = process.env): ApiRuntimeConfig {
  const parsed = rawEnvSchema.safeParse({
    HOST: sourceEnv.HOST,
    PORT: sourceEnv.PORT,
    HTTPS_PORT: sourceEnv.HTTPS_PORT,
    NODE_ENV: sourceEnv.NODE_ENV,
    CAMPUSDESK_LAB_MODE: sourceEnv.CAMPUSDESK_LAB_MODE,
    CAMPUSDESK_TLS: sourceEnv.CAMPUSDESK_TLS,
    CAMPUSDESK_SECURE_DB_PATH: sourceEnv.CAMPUSDESK_SECURE_DB_PATH,
    CAMPUSDESK_SECURE_SECRET: sourceEnv.CAMPUSDESK_SECURE_SECRET,
    ALLOWED_ORIGINS: sourceEnv.ALLOWED_ORIGINS,
    TLS_CERT_PATH: sourceEnv.TLS_CERT_PATH,
    TLS_KEY_PATH: sourceEnv.TLS_KEY_PATH,
  });

  if (!parsed.success) {
    const issueSummary = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issueSummary}`);
  }

  const data = parsed.data;

  // Non-negotiable exact loopback check (docs/LAB_SAFETY.md §2)
  if (data.HOST !== '127.0.0.1') {
    throw new Error(
      `Refusing startup: HOST must equal "127.0.0.1" (received "${data.HOST}").`,
    );
  }

  // Phase 2 Secure Mode strictly refuses Lab Mode startup
  if (data.CAMPUSDESK_LAB_MODE === 'true') {
    throw new Error(
      'Refusing startup: CAMPUSDESK_LAB_MODE=true is not permitted in Phase 2 Secure Mode.',
    );
  }

  const isTls = data.CAMPUSDESK_TLS === 'true';

  // In TLS mode (:4443), default to strict https://127.0.0.1:4443 if ALLOWED_ORIGINS only lists HTTP dev origins
  const effectiveRawOrigins =
    isTls &&
    (!data.ALLOWED_ORIGINS ||
      data.ALLOWED_ORIGINS === 'http://127.0.0.1:5173,http://127.0.0.1:4000')
      ? undefined
      : data.ALLOWED_ORIGINS;

  const allowedOrigins = parseAllowedOrigins(
    effectiveRawOrigins,
    isTls,
    data.HTTPS_PORT,
    data.PORT,
  );

  return {
    host: '127.0.0.1',
    port: data.PORT,
    httpsPort: data.HTTPS_PORT,
    nodeEnv: data.NODE_ENV,
    isTls,
    dbPath: data.CAMPUSDESK_SECURE_DB_PATH,
    secureSecret: data.CAMPUSDESK_SECURE_SECRET,
    allowedOrigins,
    tlsCertPath: data.TLS_CERT_PATH,
    tlsKeyPath: data.TLS_KEY_PATH,
  };
}
