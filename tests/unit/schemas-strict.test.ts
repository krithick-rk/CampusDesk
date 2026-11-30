import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  adminUsersQuerySchema,
  assignComplaintSchema,
  AUDIT_OUTCOMES,
  AUDIT_TARGET_TYPES,
  auditEventsQuerySchema,
  booleanQueryParamSchema,
  COMMENT_VISIBILITIES,
  COMPLAINT_PRIORITIES,
  COMPLAINT_SORT_FIELDS,
  COMPLAINT_STATUSES,
  complaintListQuerySchema,
  createCategorySchema,
  createCommentSchema,
  createComplaintSchema,
  createDepartmentSchema,
  createUserSchema,
  ERROR_CODES,
  ERROR_HTTP_STATUS,
  isDirectAssignedStatusPayload,
  isoDateOrDateTimeSchema,
  loginSchema,
  notificationsQuerySchema,
  passwordPolicySchema,
  positiveIntQueryParamSchema,
  SORT_ORDERS,
  supportAccessQuerySchema,
  supportComplaintListQuerySchema,
  TRANSITIONABLE_STATUSES,
  transitionStatusSchema,
  updateCategorySchema,
  updateComplaintMetadataSchema,
  updateDepartmentSchema,
  updateUserSchema,
  USER_ROLES,
  UUID_V4_REGEX,
  uuidParamSchema,
  uuidSchema,
} from '@campusdesk/shared';

const VALID_UUID_1 = '11111111-1111-4111-8111-111111111111';
const VALID_UUID_2 = '22222222-2222-4222-9222-222222222222';
const VALID_UUID_UPPER = 'ABCDEF12-3456-4789-ABCD-EF1234567890';
const VALID_PASSWORD =
  process.env.CAMPUSDESK_SEED_PASSWORD ?? 'TestOnly-Synthetic-Pass!2026';

describe('INPUT-01 / INPUT-02: @campusdesk/shared Error Codes & Primitives', () => {
  it('maps every ERROR_CODE to its exact canonical HTTP status code', () => {
    const expectedMap: Record<(typeof ERROR_CODES)[number], number> = {
      VALIDATION_ERROR: 400,
      INVALID_UUID: 400,
      INVALID_STATE_TRANSITION: 400,
      UNAUTHENTICATED: 401,
      INVALID_CREDENTIALS: 401,
      CSRF_VALIDATION_FAILED: 403,
      FORBIDDEN: 403,
      SUPPORT_ACCESS_REQUIRED: 403,
      NOT_FOUND: 404,
      CONFLICT: 409,
      PAYLOAD_TOO_LARGE: 413,
      UNSUPPORTED_MEDIA_TYPE: 415,
      RATE_LIMITED: 429,
      INTERNAL_ERROR: 500,
    };

    assert.equal(ERROR_CODES.length, 14);
    assert.deepEqual(
      Object.keys(ERROR_HTTP_STATUS).sort(),
      [...ERROR_CODES].sort(),
    );
    for (const code of ERROR_CODES) {
      assert.equal(ERROR_HTTP_STATUS[code], expectedMap[code]);
    }
  });

  it('uuidSchema and uuidParamSchema enforce strict RFC 4122 UUIDv4', () => {
    assert.equal(UUID_V4_REGEX.test(VALID_UUID_1), true);
    assert.equal(uuidSchema.safeParse(VALID_UUID_1).success, true);
    assert.equal(uuidSchema.safeParse(VALID_UUID_UPPER).success, true);
    assert.equal(uuidParamSchema.safeParse({ id: VALID_UUID_1 }).success, true);

    const invalidUuids = [
      'not-a-uuid',
      'dept-cse',
      '',
      // UUIDv1 (version nibble 1 instead of 4)
      '11111111-1111-1111-8111-111111111111',
      // UUIDv5 (version nibble 5 instead of 4)
      '11111111-1111-5111-8111-111111111111',
      // Invalid variant nibble (0, c, f instead of 8/9/a/b)
      '11111111-1111-4111-0111-111111111111',
      '11111111-1111-4111-c111-111111111111',
      '11111111-1111-4111-f111-111111111111',
    ];

    for (const badId of invalidUuids) {
      assert.equal(
        uuidSchema.safeParse(badId).success,
        false,
        `Expected uuidSchema to reject ${badId}`,
      );
      assert.equal(
        uuidParamSchema.safeParse({ id: badId }).success,
        false,
        `Expected uuidParamSchema to reject ${badId}`,
      );
    }

    // Unknown key rejection on uuidParamSchema (.strict())
    assert.equal(
      uuidParamSchema.safeParse({ id: VALID_UUID_1, extra: 'x' }).success,
      false,
    );
  });

  it('booleanQueryParamSchema safely parses booleans without Boolean("false") pitfall', () => {
    assert.equal(booleanQueryParamSchema.parse(true), true);
    assert.equal(booleanQueryParamSchema.parse(false), false);
    assert.equal(booleanQueryParamSchema.parse('true'), true);
    assert.equal(booleanQueryParamSchema.parse('false'), false);

    for (const invalid of ['1', '0', 'yes', 'no', 'maybe', '', 1, 0, null]) {
      assert.equal(
        booleanQueryParamSchema.safeParse(invalid).success,
        false,
        `Expected booleanQueryParamSchema to reject ${String(invalid)}`,
      );
    }
  });

  it('positiveIntQueryParamSchema enforces defaults, bounds, and rejects arrays/floats/zero', () => {
    const schemaWithMax = positiveIntQueryParamSchema(20, 50);
    const schemaNoMax = positiveIntQueryParamSchema(1);

    assert.equal(schemaWithMax.parse(undefined), 20);
    assert.equal(schemaNoMax.parse(undefined), 1);
    assert.equal(schemaWithMax.parse(1), 1);
    assert.equal(schemaWithMax.parse('1'), 1);
    assert.equal(schemaWithMax.parse(50), 50);
    assert.equal(schemaWithMax.parse('50'), 50);

    for (const invalid of [
      0,
      '0',
      -1,
      '-1',
      1.5,
      '1.5',
      '',
      'abc',
      '1e2',
      ['1'],
      true,
      null,
      51,
      '51',
    ]) {
      assert.equal(
        schemaWithMax.safeParse(invalid).success,
        false,
        `Expected positiveIntQueryParamSchema(20, 50) to reject ${JSON.stringify(invalid)}`,
      );
    }
  });

  it('isoDateOrDateTimeSchema validates calendar dates and timestamps accurately', () => {
    const validDates = [
      '2026-02-28',
      '2024-02-29', // leap year
      ' 2026-11-30 ', // trimmed
      '2026-11-30T00:00:00Z',
      '2026-11-30T23:59:59.123456Z',
      '2026-11-30T12:30:45+05:30',
      '2026-11-30T12:30:45-04:00',
    ];
    for (const d of validDates) {
      assert.equal(
        isoDateOrDateTimeSchema.safeParse(d).success,
        true,
        `Expected valid ISO date/time: ${d}`,
      );
    }

    const invalidDates = [
      '2026-02-30', // impossible Feb 30
      '2026-02-29', // non-leap year
      '2026-04-31', // April has 30 days
      '2026-13-01', // month 13
      '2026-00-10', // month 00
      '2026-01-00', // day 00
      '2026-01-32', // day 32
      '2026-01-01T24:00:00Z', // hour 24
      '2026-01-01T12:60:00Z', // minute 60
      '2026-01-01T12:00:60Z', // second 60
      '2026-01-01T12:00:00+25:00', // offset hour > 23
      '2026-01-01T12:00:00+05:60', // offset minute > 59
      '2026/01/01',
      'not-a-date',
      '',
    ];
    for (const d of invalidDates) {
      assert.equal(
        isoDateOrDateTimeSchema.safeParse(d).success,
        false,
        `Expected invalid ISO date/time rejection: ${d}`,
      );
    }
  });

  it('passwordPolicySchema enforces 12..128 chars and upper/lower/digit/special complexity', () => {
    assert.equal(passwordPolicySchema.safeParse(VALID_PASSWORD).success, true);
    assert.equal(passwordPolicySchema.safeParse('Aa1!bcdefghi').success, true); // exact 12
    assert.equal(
      passwordPolicySchema.safeParse('Aa1!' + 'x'.repeat(124)).success,
      true,
    ); // exact 128

    // Too short (11)
    assert.equal(passwordPolicySchema.safeParse('Aa1!bcdefgh').success, false);
    // Too long (129)
    assert.equal(
      passwordPolicySchema.safeParse('Aa1!' + 'x'.repeat(125)).success,
      false,
    );
    // Missing uppercase
    assert.equal(passwordPolicySchema.safeParse('aa1!bcdefghi').success, false);
    // Missing lowercase
    assert.equal(passwordPolicySchema.safeParse('AA1!BCDEFGHI').success, false);
    // Missing digit
    assert.equal(passwordPolicySchema.safeParse('Aaa!bcdefghi').success, false);
    // Missing special char
    assert.equal(passwordPolicySchema.safeParse('Aa12bcdefghi').success, false);
  });
});

describe('INPUT-01 / INPUT-02: Auth & Complaint .strict() Schemas', () => {
  it('loginSchema trims/lowercases email, validates password length, and rejects unknown keys', () => {
    const parsed = loginSchema.parse({
      email: '  Student@Campus.EDU  ',
      password: VALID_PASSWORD,
    });
    assert.equal(parsed.email, 'student@campus.edu');
    assert.equal(parsed.password, VALID_PASSWORD);

    assert.equal(
      loginSchema.safeParse({
        email: 'student@campus.edu',
        password: 'short', // < 8
      }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({
        email: 'student@campus.edu',
        password: 'x'.repeat(129),
      }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({
        email: 'not-an-email',
        password: VALID_PASSWORD,
      }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({
        email: `${'a'.repeat(250)}@b.edu`,
        password: VALID_PASSWORD,
      }).success,
      false,
    );
    assert.equal(
      loginSchema.safeParse({
        email: 'student@campus.edu',
        password: VALID_PASSWORD,
        role: 'admin',
      }).success,
      false,
    );
  });

  it('createComplaintSchema enforces lengths, defaults, UUIDv4, and strict unknown-key rejection', () => {
    const valid = createComplaintSchema.parse({
      departmentId: VALID_UUID_1,
      categoryId: VALID_UUID_2,
      subject: '  Network port offline in Lab 3  ',
      description: '  The wall ethernet jack at desk 14 has no link light.  ',
    });
    assert.equal(valid.subject, 'Network port offline in Lab 3');
    assert.equal(
      valid.description,
      'The wall ethernet jack at desk 14 has no link light.',
    );
    assert.equal(valid.priority, 'standard');

    for (const priority of COMPLAINT_PRIORITIES) {
      assert.equal(
        createComplaintSchema.safeParse({
          departmentId: VALID_UUID_1,
          categoryId: VALID_UUID_2,
          subject: 'Valid complaint subject',
          description: 'Valid complaint description exceeding twenty chars.',
          priority,
        }).success,
        true,
      );
    }

    // Boundary rejections
    assert.equal(
      createComplaintSchema.safeParse({
        departmentId: VALID_UUID_1,
        categoryId: VALID_UUID_2,
        subject: '   short   ', // trims to 5 < 10
        description: 'Valid complaint description exceeding twenty chars.',
      }).success,
      false,
    );
    assert.equal(
      createComplaintSchema.safeParse({
        departmentId: VALID_UUID_1,
        categoryId: VALID_UUID_2,
        subject: 'x'.repeat(151),
        description: 'Valid complaint description exceeding twenty chars.',
      }).success,
      false,
    );
    assert.equal(
      createComplaintSchema.safeParse({
        departmentId: VALID_UUID_1,
        categoryId: VALID_UUID_2,
        subject: 'Valid subject line',
        description: 'Too short desc', // < 20
      }).success,
      false,
    );
    assert.equal(
      createComplaintSchema.safeParse({
        departmentId: VALID_UUID_1,
        categoryId: VALID_UUID_2,
        subject: 'Valid subject line',
        description: 'x'.repeat(4001),
      }).success,
      false,
    );

    // Mass-assignment / unknown key rejection
    for (const extraKey of ['status', 'createdBy', 'assignedTo', 'ticketRef', 'extraField']) {
      assert.equal(
        createComplaintSchema.safeParse({
          departmentId: VALID_UUID_1,
          categoryId: VALID_UUID_2,
          subject: 'Valid complaint subject',
          description: 'Valid complaint description exceeding twenty chars.',
          [extraKey]: 'tampered',
        }).success,
        false,
        `Expected createComplaintSchema to reject mass-assignment key ${extraKey}`,
      );
    }
  });

  it('complaintListQuerySchema enforces defaults, enums, bounds, and rejects unknown params', () => {
    const defaults = complaintListQuerySchema.parse({});
    assert.equal(defaults.sortBy, 'createdAt');
    assert.equal(defaults.sortOrder, 'desc');
    assert.equal(defaults.page, 1);
    assert.equal(defaults.limit, 20);
    assert.equal(defaults.q, undefined);

    const emptyQ = complaintListQuerySchema.parse({ q: '   ' });
    assert.equal(emptyQ.q, undefined);

    for (const status of COMPLAINT_STATUSES) {
      assert.equal(complaintListQuerySchema.safeParse({ status }).success, true);
    }
    for (const sortBy of COMPLAINT_SORT_FIELDS) {
      assert.equal(complaintListQuerySchema.safeParse({ sortBy }).success, true);
    }
    for (const sortOrder of SORT_ORDERS) {
      assert.equal(complaintListQuerySchema.safeParse({ sortOrder }).success, true);
    }

    assert.equal(
      complaintListQuerySchema.safeParse({ limit: '51' }).success,
      false,
    );
    assert.equal(
      complaintListQuerySchema.safeParse({ sortBy: 'password_hash' }).success,
      false,
    );
    assert.equal(
      complaintListQuerySchema.safeParse({ q: 'a'.repeat(101) }).success,
      false,
    );
    assert.equal(
      complaintListQuerySchema.safeParse({ departmentId: VALID_UUID_1 }).success,
      false,
    );
  });

  it('createCommentSchema validates body, visibility defaults, and strict keys', () => {
    const def = createCommentSchema.parse({ body: '  Checking now  ' });
    assert.equal(def.body, 'Checking now');
    assert.equal(def.visibility, 'student_visible');

    for (const visibility of COMMENT_VISIBILITIES) {
      assert.equal(
        createCommentSchema.safeParse({ body: 'Note', visibility }).success,
        true,
      );
    }

    assert.equal(createCommentSchema.safeParse({ body: '   ' }).success, false);
    assert.equal(
      createCommentSchema.safeParse({ body: 'x'.repeat(2001) }).success,
      false,
    );
    assert.equal(
      createCommentSchema.safeParse({ body: 'Valid', authorId: VALID_UUID_1 }).success,
      false,
    );
  });

  it('updateComplaintMetadataSchema requires at least one field and rejects unknown keys', () => {
    assert.equal(updateComplaintMetadataSchema.safeParse({}).success, false);
    assert.equal(
      updateComplaintMetadataSchema.safeParse({ priority: 'urgent' }).success,
      true,
    );
    assert.equal(
      updateComplaintMetadataSchema.safeParse({ categoryId: VALID_UUID_1 }).success,
      true,
    );
    assert.equal(
      updateComplaintMetadataSchema.safeParse({
        priority: 'high',
        categoryId: VALID_UUID_1,
      }).success,
      true,
    );
    assert.equal(
      updateComplaintMetadataSchema.safeParse({
        priority: 'high',
        status: 'triaged',
      }).success,
      false,
    );
  });

  it('transitionStatusSchema and isDirectAssignedStatusPayload handle statuses strictly', () => {
    for (const status of TRANSITIONABLE_STATUSES) {
      assert.equal(transitionStatusSchema.safeParse({ status }).success, true);
    }

    const withBlankReason = transitionStatusSchema.parse({
      status: 'closed',
      reason: '   ',
    });
    assert.equal(withBlankReason.reason, undefined);

    assert.equal(
      transitionStatusSchema.safeParse({ status: 'submitted' }).success,
      false,
    );
    assert.equal(
      transitionStatusSchema.safeParse({ status: 'assigned' }).success,
      false,
    );
    assert.equal(
      transitionStatusSchema.safeParse({
        status: 'closed',
        reason: 'x'.repeat(501),
      }).success,
      false,
    );
    assert.equal(
      transitionStatusSchema.safeParse({
        status: 'closed',
        assignedTo: VALID_UUID_1,
      }).success,
      false,
    );

    assert.equal(isDirectAssignedStatusPayload({ status: 'assigned' }), true);
    assert.equal(
      isDirectAssignedStatusPayload({ status: 'assigned', reason: 'Assigning' }),
      true,
    );
    assert.equal(
      isDirectAssignedStatusPayload({ status: 'assigned', extra: true }),
      false,
    );
    assert.equal(isDirectAssignedStatusPayload({ status: 'triaged' }), false);
    assert.equal(isDirectAssignedStatusPayload(null), false);
  });

  it('assignComplaintSchema enforces UUIDv4 facultyId and rejects null/unknown keys', () => {
    assert.equal(
      assignComplaintSchema.safeParse({ facultyId: VALID_UUID_1 }).success,
      true,
    );
    assert.equal(
      assignComplaintSchema.safeParse({ facultyId: null }).success,
      false,
    );
    assert.equal(
      assignComplaintSchema.safeParse({
        facultyId: VALID_UUID_1,
        status: 'assigned',
      }).success,
      false,
    );
  });
});

describe('INPUT-01 / INPUT-02: Admin & Notification .strict() Schemas', () => {
  it('adminUsersQuerySchema validates role, isActive, pagination, and rejects unknown keys', () => {
    const def = adminUsersQuerySchema.parse({});
    assert.equal(def.page, 1);
    assert.equal(def.limit, 50);

    for (const role of USER_ROLES) {
      assert.equal(adminUsersQuerySchema.safeParse({ role }).success, true);
    }
    assert.equal(
      adminUsersQuerySchema.parse({ isActive: 'false' }).isActive,
      false,
    );
    assert.equal(
      adminUsersQuerySchema.safeParse({ limit: '100' }).success,
      true,
    );
    assert.equal(
      adminUsersQuerySchema.safeParse({ limit: '101' }).success,
      false,
    );
    assert.equal(
      adminUsersQuerySchema.safeParse({ extraField: 'x' }).success,
      false,
    );
  });

  it('createUserSchema enforces role/departmentId/supportAccessEnabled invariants and strict keys', () => {
    // Valid admin
    const admin = createUserSchema.parse({
      email: '  Admin@Campus.EDU ',
      displayName: '  System Admin  ',
      password: VALID_PASSWORD,
      role: 'admin',
      departmentId: null,
      supportAccessEnabled: true,
    });
    assert.equal(admin.email, 'admin@campus.edu');
    assert.equal(admin.displayName, 'System Admin');
    assert.equal(admin.supportAccessEnabled, true);

    // Valid non-admin (student/faculty/hod)
    for (const role of ['student', 'faculty', 'hod'] as const) {
      const parsed = createUserSchema.parse({
        email: `${role}@campus.edu`,
        displayName: `Test ${role}`,
        password: VALID_PASSWORD,
        role,
        departmentId: VALID_UUID_1,
      });
      assert.equal(parsed.supportAccessEnabled, false);
    }

    // Invalid: admin with departmentId
    assert.equal(
      createUserSchema.safeParse({
        email: 'a@campus.edu',
        displayName: 'Admin',
        password: VALID_PASSWORD,
        role: 'admin',
        departmentId: VALID_UUID_1,
      }).success,
      false,
    );

    // Invalid: non-admin with null departmentId
    for (const role of ['student', 'faculty', 'hod'] as const) {
      assert.equal(
        createUserSchema.safeParse({
          email: `${role}@campus.edu`,
          displayName: `Test ${role}`,
          password: VALID_PASSWORD,
          role,
          departmentId: null,
        }).success,
        false,
      );
      // Invalid: non-admin with supportAccessEnabled: true
      assert.equal(
        createUserSchema.safeParse({
          email: `${role}@campus.edu`,
          displayName: `Test ${role}`,
          password: VALID_PASSWORD,
          role,
          departmentId: VALID_UUID_1,
          supportAccessEnabled: true,
        }).success,
        false,
      );
    }

    // Unknown key rejection
    assert.equal(
      createUserSchema.safeParse({
        email: 's@campus.edu',
        displayName: 'Student',
        password: VALID_PASSWORD,
        role: 'student',
        departmentId: VALID_UUID_1,
        isActive: true,
      }).success,
      false,
    );
  });

  it('updateUserSchema enforces non-empty payload, cross-field invariants, and strict keys', () => {
    assert.equal(updateUserSchema.safeParse({}).success, false);
    assert.equal(
      updateUserSchema.safeParse({ isActive: false }).success,
      true,
    );
    assert.equal(
      updateUserSchema.safeParse({
        role: 'admin',
        departmentId: null,
        supportAccessEnabled: true,
      }).success,
      true,
    );

    // Cross-field failures
    assert.equal(
      updateUserSchema.safeParse({
        role: 'admin',
        departmentId: VALID_UUID_1,
      }).success,
      false,
    );
    assert.equal(
      updateUserSchema.safeParse({
        role: 'faculty',
        departmentId: null,
      }).success,
      false,
    );
    assert.equal(
      updateUserSchema.safeParse({
        role: 'hod',
        supportAccessEnabled: true,
      }).success,
      false,
    );
    // Weak password rejected
    assert.equal(
      updateUserSchema.safeParse({ password: 'weakpassword' }).success,
      false,
    );
    // Unknown key rejected
    assert.equal(
      updateUserSchema.safeParse({ isActive: false, email: 'x@y.edu' }).success,
      false,
    );
  });

  it('createDepartmentSchema & updateDepartmentSchema enforce uppercase code and strict keys', () => {
    const dept = createDepartmentSchema.parse({
      code: '  cse_01-a ',
      name: '  Computer Science  ',
    });
    assert.equal(dept.code, 'CSE_01-A');
    assert.equal(dept.name, 'Computer Science');

    assert.equal(
      createDepartmentSchema.safeParse({ code: 'A', name: 'Too Short Code' })
        .success,
      false,
    );
    assert.equal(
      createDepartmentSchema.safeParse({
        code: 'CS@1',
        name: 'Invalid Symbol',
      }).success,
      false,
    );
    assert.equal(
      createDepartmentSchema.safeParse({
        code: 'CSE',
        name: 'Computer Science',
        isActive: true,
      }).success,
      false,
    );

    assert.equal(updateDepartmentSchema.safeParse({}).success, false);
    assert.equal(
      updateDepartmentSchema.safeParse({ isActive: false }).success,
      true,
    );
    assert.equal(
      updateDepartmentSchema.safeParse({ isActive: false, id: VALID_UUID_1 })
        .success,
      false,
    );
  });

  it('createCategorySchema & updateCategorySchema validate lengths and strict keys', () => {
    const cat = createCategorySchema.parse({ name: '  IT Support  ' });
    assert.equal(cat.name, 'IT Support');

    assert.equal(createCategorySchema.safeParse({ name: 'A' }).success, false);
    assert.equal(
      createCategorySchema.safeParse({ name: 'Valid', isActive: true }).success,
      false,
    );

    assert.equal(updateCategorySchema.safeParse({}).success, false);
    assert.equal(
      updateCategorySchema.safeParse({ isActive: false }).success,
      true,
    );
    assert.equal(
      updateCategorySchema.safeParse({ name: 'Updated', extra: 1 }).success,
      false,
    );
  });

  it('supportAccessQuerySchema & supportComplaintListQuerySchema enforce mandatory reason and strict keys', () => {
    assert.equal(supportAccessQuerySchema.safeParse({}).success, false);
    assert.equal(
      supportAccessQuerySchema.safeParse({ reason: '  too short  ' }).success,
      false,
    );
    assert.equal(
      supportAccessQuerySchema.safeParse({ reason: 'x'.repeat(251) }).success,
      false,
    );
    assert.equal(
      supportAccessQuerySchema.safeParse({
        reason: 'Investigating ticket routing bug 123',
      }).success,
      true,
    );
    assert.equal(
      supportAccessQuerySchema.safeParse({
        reason: 'Investigating ticket routing bug 123',
        extra: 'x',
      }).success,
      false,
    );

    assert.equal(supportComplaintListQuerySchema.safeParse({}).success, false);
    const listParsed = supportComplaintListQuerySchema.parse({
      reason: 'Auditing department queue filter',
      q: '  ',
      departmentId: VALID_UUID_1,
    });
    assert.equal(listParsed.q, undefined);
    assert.equal(listParsed.page, 1);
    assert.equal(listParsed.limit, 20);
    assert.equal(
      supportComplaintListQuerySchema.safeParse({
        reason: 'Auditing department queue filter',
        limit: '51',
      }).success,
      false,
    );
    assert.equal(
      supportComplaintListQuerySchema.safeParse({
        reason: 'Auditing department queue filter',
        unknown: '1',
      }).success,
      false,
    );
  });

  it('auditEventsQuerySchema & notificationsQuerySchema enforce strict filters, dates, and bounds', () => {
    const auditDefaults = auditEventsQuerySchema.parse({});
    assert.equal(auditDefaults.page, 1);
    assert.equal(auditDefaults.limit, 20);

    for (const targetType of AUDIT_TARGET_TYPES) {
      assert.equal(
        auditEventsQuerySchema.safeParse({ targetType }).success,
        true,
      );
    }
    for (const outcome of AUDIT_OUTCOMES) {
      assert.equal(auditEventsQuerySchema.safeParse({ outcome }).success, true);
    }
    assert.equal(
      auditEventsQuerySchema.safeParse({
        actorUserId: VALID_UUID_1,
        targetId: VALID_UUID_2,
        from: '2026-01-01',
        to: '2026-12-31T23:59:59Z',
        limit: '100',
      }).success,
      true,
    );
    assert.equal(
      auditEventsQuerySchema.safeParse({ from: '2026-02-30' }).success,
      false,
    );
    assert.equal(
      auditEventsQuerySchema.safeParse({ limit: '101' }).success,
      false,
    );
    assert.equal(
      auditEventsQuerySchema.safeParse({ extra: 'x' }).success,
      false,
    );

    const notifDefaults = notificationsQuerySchema.parse({});
    assert.equal(notifDefaults.page, 1);
    assert.equal(notifDefaults.limit, 20);
    assert.equal(
      notificationsQuerySchema.parse({ unreadOnly: 'true' }).unreadOnly,
      true,
    );
    assert.equal(
      notificationsQuerySchema.safeParse({ unreadOnly: 'maybe' }).success,
      false,
    );
    assert.equal(
      notificationsQuerySchema.safeParse({ limit: '51' }).success,
      false,
    );
    assert.equal(
      notificationsQuerySchema.safeParse({ userId: VALID_UUID_1 }).success,
      false,
    );
  });
});
