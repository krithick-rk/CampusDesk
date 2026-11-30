import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminUsersQuerySchema,
  assignComplaintSchema,
  booleanQueryParamSchema,
  complaintListQuerySchema,
  createCategorySchema,
  createCommentSchema,
  createComplaintSchema,
  createDepartmentSchema,
  createUserSchema,
  isoDateOrDateTimeSchema,
  loginSchema,
  notificationsQuerySchema,
  passwordPolicySchema,
  positiveIntQueryParamSchema,
  supportAccessQuerySchema,
  supportComplaintListQuerySchema,
  transitionStatusSchema,
  updateCategorySchema,
  updateComplaintMetadataSchema,
  updateDepartmentSchema,
  updateUserSchema,
  uuidParamSchema,
  uuidSchema,
} from '../../packages/shared/src/index.js';

test('ZOD4-MIG-01: RFC 4122 UUIDv4 validation and unknown-key rejection', () => {
  const validId = '11111111-1111-4111-8111-000000000001';
  assert.equal(uuidSchema.safeParse(validId).success, true);
  assert.equal(uuidSchema.safeParse('not-a-uuid').success, false);
  assert.equal(uuidSchema.safeParse('').success, false);

  const parsedParam = uuidParamSchema.safeParse({ id: validId });
  assert.equal(parsedParam.success, true);

  // Unknown key rejection
  const extraParam = uuidParamSchema.safeParse({ id: validId, extra: 'forbidden' });
  assert.equal(extraParam.success, false);
});

test('ZOD4-MIG-02: Query parameter schemas, coercion, defaults, and bounds', () => {
  // Boolean query param
  assert.equal(booleanQueryParamSchema.safeParse('true').data, true);
  assert.equal(booleanQueryParamSchema.safeParse('false').data, false);
  assert.equal(booleanQueryParamSchema.safeParse(true).data, true);
  assert.equal(booleanQueryParamSchema.safeParse('invalid').success, false);

  // Positive integer query param
  const pageSchema = positiveIntQueryParamSchema(1, 100);
  assert.equal(pageSchema.safeParse(undefined).data, 1);
  assert.equal(pageSchema.safeParse('5').data, 5);
  assert.equal(pageSchema.safeParse(10).data, 10);
  assert.equal(pageSchema.safeParse('0').success, false);
  assert.equal(pageSchema.safeParse('-1').success, false);
  assert.equal(pageSchema.safeParse('101').success, false);
  assert.equal(pageSchema.safeParse(['5']).success, false);
  assert.equal(pageSchema.safeParse('abc').success, false);
});

test('ZOD4-MIG-03: ISO 8601 calendar date and timestamp validation', () => {
  assert.equal(isoDateOrDateTimeSchema.safeParse('2026-11-30').success, true);
  assert.equal(isoDateOrDateTimeSchema.safeParse('2026-11-30T19:00:00Z').success, true);
  assert.equal(isoDateOrDateTimeSchema.safeParse('2026-11-30T19:00:00+05:30').success, true);

  // Invalid calendar dates
  assert.equal(isoDateOrDateTimeSchema.safeParse('2026-02-30').success, false); // Feb 30 does not exist
  assert.equal(isoDateOrDateTimeSchema.safeParse('not-a-date').success, false);
});

test('ZOD4-MIG-04: Password policy complexity rules (12..128 chars, 4 character classes)', () => {
  assert.equal(passwordPolicySchema.safeParse('ValidPass123!').success, true);
  assert.equal(passwordPolicySchema.safeParse('short1!Aa').success, false); // < 12 chars
  assert.equal(passwordPolicySchema.safeParse('Alllowercase1!').success, true);
  assert.equal(passwordPolicySchema.safeParse('NOLOWERCASE123!').success, false);
  assert.equal(passwordPolicySchema.safeParse('NoSpecialChar123').success, false);
  assert.equal(passwordPolicySchema.safeParse('NoDigitsHere!!!Aa').success, false);
});

test('ZOD4-MIG-05: Auth & Complaint strict schemas with trimmed inputs', () => {
  // Login
  const loginRes = loginSchema.safeParse({
    email: '  STUDENT1@campus.edu  ',
    password: 'Password123!',
  });
  assert.equal(loginRes.success, true);
  if (loginRes.success) {
    assert.equal(loginRes.data.email, 'student1@campus.edu');
  }

  // Unknown key in login rejected
  assert.equal(
    loginSchema.safeParse({
      email: 'student1@campus.edu',
      password: 'Password123!',
      malicious: 'payload',
    }).success,
    false,
  );

  // Create complaint
  const complaintRes = createComplaintSchema.safeParse({
    departmentId: '11111111-1111-4111-8111-000000000001',
    categoryId: '22222222-2222-4222-8222-000000000002',
    subject: 'A'.repeat(50),
    description: 'B'.repeat(100),
  });
  assert.equal(complaintRes.success, true);
  if (complaintRes.success) {
    assert.equal(complaintRes.data.priority, 'standard'); // Default verified
  }
});

test('ZOD4-MIG-06: SuperRefine cross-field invariants in user creation and update', () => {
  // Admin requires departmentId === null
  assert.equal(
    createUserSchema.safeParse({
      email: 'admin@campus.edu',
      displayName: 'Admin User',
      password: 'ValidPass123!',
      role: 'admin',
      departmentId: null,
      supportAccessEnabled: true,
    }).success,
    true,
  );

  // Admin with departmentId fails
  assert.equal(
    createUserSchema.safeParse({
      email: 'admin@campus.edu',
      displayName: 'Admin User',
      password: 'ValidPass123!',
      role: 'admin',
      departmentId: '11111111-1111-4111-8111-000000000001',
      supportAccessEnabled: false,
    }).success,
    false,
  );

  // Student with departmentId === null fails
  assert.equal(
    createUserSchema.safeParse({
      email: 'student@campus.edu',
      displayName: 'Student User',
      password: 'ValidPass123!',
      role: 'student',
      departmentId: null,
      supportAccessEnabled: false,
    }).success,
    false,
  );

  // Student with supportAccessEnabled === true fails
  assert.equal(
    createUserSchema.safeParse({
      email: 'student@campus.edu',
      displayName: 'Student User',
      password: 'ValidPass123!',
      role: 'student',
      departmentId: '11111111-1111-4111-8111-000000000001',
      supportAccessEnabled: true,
    }).success,
    false,
  );
});

test('ZOD4-MIG-07: Error issue formatting compatibility', () => {
  const result = loginSchema.safeParse({
    email: 'invalid-email',
    password: 'short',
    extra: 'unknown',
  });
  assert.equal(result.success, false);
  if (!result.success) {
    assert.equal(Array.isArray(result.error.issues), true);
    assert.equal(result.error.issues.length >= 2, true);
    for (const issue of result.error.issues) {
      assert.equal(typeof issue.message, 'string');
      assert.equal(Array.isArray(issue.path), true);
    }
  }
});
