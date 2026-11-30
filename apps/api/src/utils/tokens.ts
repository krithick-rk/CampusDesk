import crypto from 'node:crypto';

/**
 * Generates an opaque 256-bit (32-byte) random hex token for sessions or CSRF secrets.
 */
export function generateOpaqueToken256(): string {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Computes SHA-256 hex digest of an opaque session bearer token.
 */
export function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

/**
 * Derives a deterministic per-session CSRF token: HMAC-SHA256(csrf_secret, session.id).
 */
export function computeCsrfToken(csrfSecret: string, sessionId: string): string {
  return crypto.createHmac('sha256', csrfSecret).update(sessionId, 'utf8').digest('hex');
}

/**
 * Constant-time equality check for hex tokens/HMAC digests.
 */
export function timingSafeEqualStrings(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

/**
 * Pseudonymizes an untrusted identifier (such as unknown login email) for safe audit logging.
 */
export function sha256Prefix(value: string, length = 12): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex').slice(0, length);
}

/**
 * Parses cookie header into a map without external dependencies.
 */
export function parseCookies(cookieHeader: string | undefined): Map<string, string> {
  const map = new Map<string, string>();
  if (!cookieHeader) {
    return map;
  }

  for (const part of cookieHeader.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) {
      continue;
    }
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) {
      continue;
    }
    const key = trimmed.slice(0, eqIdx).trim();
    const rawVal = trimmed.slice(eqIdx + 1).trim();
    try {
      map.set(key, decodeURIComponent(rawVal));
    } catch {
      map.set(key, rawVal);
    }
  }

  return map;
}
