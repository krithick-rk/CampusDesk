import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt) as (
  password: crypto.BinaryLike,
  salt: crypto.BinaryLike,
  keylen: number,
  options: crypto.ScryptOptions,
) => Promise<Buffer>;

const SCRYPT_PARAMS = {
  N: 16384,
  r: 8,
  p: 1,
  keylen: 64,
  maxmem: 64 * 1024 * 1024,
} as const;

const SYNTHETIC_PASSWORD =
  process.env.CAMPUSDESK_SEED_PASSWORD ?? 'TestOnly-Synthetic-Pass!2026';

interface ScryptCallRecord {
  saltHex: string;
  keylen: number;
  options: crypto.ScryptOptions;
}

interface CryptoPrimitives {
  scryptDerive: (password: string, saltHex: string) => Promise<Buffer>;
  timingSafeEqual: (a: Buffer, b: Buffer) => boolean;
}

async function hashPassword(password: string): Promise<string> {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const derived = await scryptAsync(password, saltHex, SCRYPT_PARAMS.keylen, {
    N: SCRYPT_PARAMS.N,
    r: SCRYPT_PARAMS.r,
    p: SCRYPT_PARAMS.p,
    maxmem: SCRYPT_PARAMS.maxmem,
  });
  return `scrypt$v=1$N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p}$${saltHex}$${derived.toString('hex')}`;
}

async function verifyPassword(
  password: string,
  storedHash: string,
  primitives: CryptoPrimitives,
): Promise<boolean> {
  const parts = storedHash.split('$');
  if (
    parts.length !== 5 ||
    parts[0] !== 'scrypt' ||
    parts[1] !== 'v=1' ||
    parts[2] !== `N=${SCRYPT_PARAMS.N},r=${SCRYPT_PARAMS.r},p=${SCRYPT_PARAMS.p}`
  ) {
    return false;
  }

  const saltHex = parts[3];
  const expectedHex = parts[4];
  if (!saltHex || !expectedHex || !/^[0-9a-f]+$/i.test(expectedHex) || expectedHex.length % 2 !== 0) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const derivedBuf = await primitives.scryptDerive(password, saltHex);
  if (derivedBuf.length !== expectedBuf.length) {
    return false;
  }
  return primitives.timingSafeEqual(derivedBuf, expectedBuf);
}

interface AuthUserRecord {
  id: string;
  email: string;
  passwordHash: string;
  isActive: boolean;
}

async function authenticateWithDummyParity(
  user: AuthUserRecord | null,
  candidatePassword: string,
  dummyHash: string,
  primitives: CryptoPrimitives,
): Promise<{ authenticated: true; userId: string } | { authenticated: false; code: 'INVALID_CREDENTIALS' }> {
  const targetHash = user ? user.passwordHash : dummyHash;
  const passwordMatches = await verifyPassword(
    candidatePassword,
    targetHash,
    primitives,
  );

  if (!user || !user.isActive || !passwordMatches) {
    return { authenticated: false, code: 'INVALID_CREDENTIALS' };
  }

  return { authenticated: true, userId: user.id };
}

function generateSessionToken(): { rawToken: string; tokenHash: string } {
  const rawToken = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
  return { rawToken, tokenHash };
}

function deriveCsrfToken(csrfSecret: string, sessionId: string): string {
  return crypto
    .createHmac('sha256', csrfSecret)
    .update(sessionId)
    .digest('hex');
}

function verifyCsrfToken(
  csrfSecret: string,
  sessionId: string,
  providedToken: string,
): boolean {
  if (!/^[0-9a-f]{64}$/i.test(providedToken)) {
    return false;
  }
  const expectedToken = deriveCsrfToken(csrfSecret, sessionId);
  const expectedBuf = Buffer.from(expectedToken, 'hex');
  const providedBuf = Buffer.from(providedToken.toLowerCase(), 'hex');
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

describe('AUTH-03 / AUTH-04: Async scrypt, Dummy-Hash Parity, Session SHA-256 & CSRF HMAC', () => {
  const defaultPrimitives: CryptoPrimitives = {
    scryptDerive: (password, saltHex) =>
      scryptAsync(password, saltHex, SCRYPT_PARAMS.keylen, {
        N: SCRYPT_PARAMS.N,
        r: SCRYPT_PARAMS.r,
        p: SCRYPT_PARAMS.p,
        maxmem: SCRYPT_PARAMS.maxmem,
      }),
    timingSafeEqual: (a, b) => crypto.timingSafeEqual(a, b),
  };

  it('hashes passwords with versioned async scrypt (N=16384,r=8,p=1,keylen=64) and unique 16B salts', async () => {
    const hash1 = await hashPassword(SYNTHETIC_PASSWORD);
    const hash2 = await hashPassword(SYNTHETIC_PASSWORD);

    assert.notEqual(hash1, hash2);
    const pattern =
      /^scrypt\$v=1\$N=16384,r=8,p=1\$[0-9a-f]{32}\$[0-9a-f]{128}$/;
    assert.match(hash1, pattern);
    assert.match(hash2, pattern);

    assert.equal(
      await verifyPassword(SYNTHETIC_PASSWORD, hash1, defaultPrimitives),
      true,
    );
    assert.equal(
      await verifyPassword('Wrong-Password-2026!', hash1, defaultPrimitives),
      false,
    );
  });

  it('handles malformed or length-mismatched stored hashes without timingSafeEqual RangeError', async () => {
    const validHash = await hashPassword(SYNTHETIC_PASSWORD);
    const parts = validHash.split('$');
    const shortDerivedHash = `${parts[0]}$${parts[1]}$${parts[2]}$${parts[3]}$abcd`;

    assert.equal(
      await verifyPassword(SYNTHETIC_PASSWORD, shortDerivedHash, defaultPrimitives),
      false,
    );
    assert.equal(
      await verifyPassword(SYNTHETIC_PASSWORD, 'invalid-format', defaultPrimitives),
      false,
    );
    assert.equal(
      await verifyPassword(
        SYNTHETIC_PASSWORD,
        'scrypt$v=2$N=16384,r=8,p=1$00$00',
        defaultPrimitives,
      ),
      false,
    );
  });

  it('executes identical async scrypt + timingSafeEqual work for wrong password, unknown email, and suspended account', async () => {
    const userHash = await hashPassword(SYNTHETIC_PASSWORD);
    const dummyHash = await hashPassword(
      crypto.randomBytes(32).toString('hex'),
    );

    const activeUser: AuthUserRecord = {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'student@campus.edu',
      passwordHash: userHash,
      isActive: true,
    };
    const suspendedUser: AuthUserRecord = {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'suspended@campus.edu',
      passwordHash: userHash,
      isActive: false,
    };

    const runWithInstrumentation = async (
      user: AuthUserRecord | null,
      candidatePassword: string,
    ) => {
      const scryptCalls: ScryptCallRecord[] = [];
      let timingSafeCalls = 0;

      const instrumented: CryptoPrimitives = {
        scryptDerive: async (password, saltHex) => {
          const options: crypto.ScryptOptions = {
            N: SCRYPT_PARAMS.N,
            r: SCRYPT_PARAMS.r,
            p: SCRYPT_PARAMS.p,
            maxmem: SCRYPT_PARAMS.maxmem,
          };
          scryptCalls.push({
            saltHex,
            keylen: SCRYPT_PARAMS.keylen,
            options,
          });
          return scryptAsync(password, saltHex, SCRYPT_PARAMS.keylen, options);
        },
        timingSafeEqual: (a, b) => {
          timingSafeCalls += 1;
          return crypto.timingSafeEqual(a, b);
        },
      };

      const result = await authenticateWithDummyParity(
        user,
        candidatePassword,
        dummyHash,
        instrumented,
      );
      return { result, scryptCalls, timingSafeCalls };
    };

    const wrongPassRun = await runWithInstrumentation(
      activeUser,
      'Wrong-Synthetic-Password!999',
    );
    const unknownUserRun = await runWithInstrumentation(
      null,
      SYNTHETIC_PASSWORD,
    );
    const suspendedCorrectPassRun = await runWithInstrumentation(
      suspendedUser,
      SYNTHETIC_PASSWORD,
    );
    const validLoginRun = await runWithInstrumentation(
      activeUser,
      SYNTHETIC_PASSWORD,
    );

    // All three failure paths must return identical non-enumerating result
    assert.deepEqual(wrongPassRun.result, {
      authenticated: false,
      code: 'INVALID_CREDENTIALS',
    });
    assert.deepEqual(unknownUserRun.result, {
      authenticated: false,
      code: 'INVALID_CREDENTIALS',
    });
    assert.deepEqual(suspendedCorrectPassRun.result, {
      authenticated: false,
      code: 'INVALID_CREDENTIALS',
    });

    // Valid login succeeds
    assert.deepEqual(validLoginRun.result, {
      authenticated: true,
      userId: activeUser.id,
    });

    // Every failure path executed scrypt + timingSafeEqual exactly once with identical cost params
    for (const run of [wrongPassRun, unknownUserRun, suspendedCorrectPassRun]) {
      assert.equal(run.scryptCalls.length, 1);
      assert.equal(run.timingSafeCalls, 1);
      assert.deepEqual(run.scryptCalls[0]?.options, {
        N: SCRYPT_PARAMS.N,
        r: SCRYPT_PARAMS.r,
        p: SCRYPT_PARAMS.p,
        maxmem: SCRYPT_PARAMS.maxmem,
      });
      assert.equal(run.scryptCalls[0]?.keylen, SCRYPT_PARAMS.keylen);
    }
  });

  it('generates 256-bit random session tokens and 64-char hex SHA-256 digests', () => {
    const s1 = generateSessionToken();
    const s2 = generateSessionToken();

    assert.match(s1.rawToken, /^[0-9a-f]{64}$/);
    assert.match(s1.tokenHash, /^[0-9a-f]{64}$/);
    assert.notEqual(s1.rawToken, s1.tokenHash);
    assert.notEqual(s1.rawToken, s2.rawToken);
    assert.notEqual(s1.tokenHash, s2.tokenHash);

    // Deterministic SHA-256 verification
    const recomputed = crypto
      .createHash('sha256')
      .update(s1.rawToken)
      .digest('hex');
    assert.equal(recomputed, s1.tokenHash);
  });

  it('derives stable per-session HMAC-SHA256 CSRF tokens and verifies in constant time', () => {
    const csrfSecret = crypto.randomBytes(32).toString('hex');
    const otherSecret = crypto.randomBytes(32).toString('hex');
    const sessionId1 = '11111111-1111-4111-8111-111111111111';
    const sessionId2 = '22222222-2222-4222-8222-222222222222';

    const tokenA = deriveCsrfToken(csrfSecret, sessionId1);
    const tokenB = deriveCsrfToken(csrfSecret, sessionId1);
    const tokenOtherSession = deriveCsrfToken(csrfSecret, sessionId2);
    const tokenOtherSecret = deriveCsrfToken(otherSecret, sessionId1);

    assert.match(tokenA, /^[0-9a-f]{64}$/);
    assert.equal(tokenA, tokenB); // Stable across concurrent tabs
    assert.notEqual(tokenA, tokenOtherSession);
    assert.notEqual(tokenA, tokenOtherSecret);

    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, tokenA), true);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, tokenA.toUpperCase()), true);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, tokenOtherSession), false);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, tokenOtherSecret), false);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, ''), false);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, 'short-token'), false);
    assert.equal(verifyCsrfToken(csrfSecret, sessionId1, 'z'.repeat(64)), false);
  });
});
