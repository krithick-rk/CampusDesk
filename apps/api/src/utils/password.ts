import crypto from 'node:crypto';

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const SALT_BYTES = 16;
const MAX_CONCURRENT_SCRYPT = 6;

const STORED_HASH_PREFIX = 'scrypt$v=1$N=16384,r=8,p=1$';

/**
 * Bounded semaphore protecting libuv's thread pool under concurrent scrypt operations
 * per docs/SECURITY_DESIGN.md §1.1 and ADR-003.
 */
class ScryptSemaphore {
  private active = 0;
  private readonly waiters: Array<() => void> = [];

  constructor(private readonly maxConcurrent: number) {}

  async acquire(): Promise<void> {
    if (this.active < this.maxConcurrent) {
      this.active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      this.waiters.push(() => {
        this.active += 1;
        resolve();
      });
    });
  }

  release(): void {
    this.active = Math.max(0, this.active - 1);
    const next = this.waiters.shift();
    if (next) {
      next();
    }
  }
}

const scryptSemaphore = new ScryptSemaphore(MAX_CONCURRENT_SCRYPT);

function scryptAsync(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(
      password,
      salt,
      SCRYPT_KEYLEN,
      {
        N: SCRYPT_N,
        r: SCRYPT_R,
        p: SCRYPT_P,
        maxmem: SCRYPT_MAXMEM,
      },
      (err, derivedKey) => {
        if (err) {
          reject(err);
          return;
        }
        resolve(derivedKey);
      },
    );
  });
}

async function deriveScryptKey(password: string, salt: Buffer): Promise<Buffer> {
  await scryptSemaphore.acquire();
  try {
    return await scryptAsync(password, salt);
  } finally {
    scryptSemaphore.release();
  }
}

/**
 * Hashes a password using async salted scrypt (N=16384, r=8, p=1, keylen=64).
 */
export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(SALT_BYTES);
  const derivedKey = await deriveScryptKey(password, salt);
  return `${STORED_HASH_PREFIX}${salt.toString('hex')}$${derivedKey.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored versioned scrypt string
 * using length-checked crypto.timingSafeEqual.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  if (!storedHash.startsWith(STORED_HASH_PREFIX)) {
    return false;
  }

  const remainder = storedHash.slice(STORED_HASH_PREFIX.length);
  const parts = remainder.split('$');
  if (parts.length !== 2) {
    return false;
  }

  const saltHex = parts[0];
  const expectedHex = parts[1];
  if (!saltHex || !expectedHex) {
    return false;
  }

  if (!/^[0-9a-f]+$/i.test(saltHex) || !/^[0-9a-f]+$/i.test(expectedHex)) {
    return false;
  }

  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(expectedHex, 'hex');
  if (salt.length !== SALT_BYTES || expected.length !== SCRYPT_KEYLEN) {
    return false;
  }

  const derived = await deriveScryptKey(password, salt);
  if (derived.length !== expected.length) {
    return false;
  }

  return crypto.timingSafeEqual(derived, expected);
}

// Startup-generated non-secret dummy salt & hash for timing-parity failure paths
const DUMMY_SALT = crypto.randomBytes(SALT_BYTES);
const DUMMY_KEY = crypto.randomBytes(SCRYPT_KEYLEN);

/**
 * Executes async scrypt + timingSafeEqual against a startup-generated dummy salt/hash
 * on unknown, disabled, or locked account login paths (ADR-003).
 */
export async function verifyDummyPassword(password: string): Promise<false> {
  const derived = await deriveScryptKey(password, DUMMY_SALT);
  if (derived.length === DUMMY_KEY.length) {
    crypto.timingSafeEqual(derived, DUMMY_KEY);
  }
  return false;
}
