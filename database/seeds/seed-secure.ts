import { pathToFileURL } from 'node:url';
import { passwordPolicySchema } from '@campusdesk/shared';
import { loadEnvIfPresent } from '../../apps/api/src/config/env.js';
import { hashPassword } from '../../apps/api/src/utils/password.js';
import {
  openDatabase,
  runInImmediateTransaction,
  runMigrations,
  type DatabaseHandle,
} from '../client.js';

const PLACEHOLDER_SEED_PASSWORD = 'replace-with-local-dev-seed-password';

export const SEED_IDS = {
  departments: {
    CSE: 'a1b2c3d4-1111-4111-8111-000000000001',
    ECE: 'a1b2c3d4-1111-4111-8111-000000000002',
    FAC: 'a1b2c3d4-1111-4111-8111-000000000003',
    IT: 'a1b2c3d4-1111-4111-8111-000000000004',
  },
  categories: {
    facilities: 'b1b2c3d4-2222-4222-8222-000000000001',
    itSupport: 'b1b2c3d4-2222-4222-8222-000000000002',
    academics: 'b1b2c3d4-2222-4222-8222-000000000003',
    administration: 'b1b2c3d4-2222-4222-8222-000000000004',
  },
  users: {
    student1: 'c1f7b0e1-7c9b-4b2a-8801-000000000001',
    student2: 'c1f7b0e1-7c9b-4b2a-8801-000000000002',
    student3: 'c1f7b0e1-7c9b-4b2a-8801-000000000003',
    inactiveStudent: 'c1f7b0e1-7c9b-4b2a-8801-000000000004',
    faculty1: 'd1d2d3d4-3333-4333-8333-000000000001',
    faculty2: 'd1d2d3d4-3333-4333-8333-000000000002',
    faculty3: 'd1d2d3d4-3333-4333-8333-000000000003',
    inactiveFaculty: 'd1d2d3d4-3333-4333-8333-000000000004',
    hodCse: 'e1e2e3e4-4444-4444-8444-000000000001',
    hodEce: 'e1e2e3e4-4444-4444-8444-000000000002',
    admin: 'f1f2f3f4-5555-4555-8555-000000000001',
    adminSupport: 'f1f2f3f4-5555-4555-8555-000000000002',
  },
  complaints: {
    submitted: '11111111-1111-4111-8111-000000000001',
    triaged: '11111111-1111-4111-8111-000000000002',
    assigned: '11111111-1111-4111-8111-000000000003',
    inProgress: '11111111-1111-4111-8111-000000000004',
    resolvedRecent: '11111111-1111-4111-8111-000000000005',
    resolvedExpired: '11111111-1111-4111-8111-000000000006',
    closed: '11111111-1111-4111-8111-000000000007',
    reopenedEce: '11111111-1111-4111-8111-000000000008',
    reopenedCse: '11111111-1111-4111-8111-000000000009',
  },
} as const;

export function assertValidSeedPassword(rawPassword: string | undefined): string {
  if (!rawPassword || rawPassword.trim() === '') {
    throw new Error(
      'CAMPUSDESK_SEED_PASSWORD is required and must not be empty.',
    );
  }
  if (rawPassword === PLACEHOLDER_SEED_PASSWORD) {
    throw new Error(
      'Refusing seed: CAMPUSDESK_SEED_PASSWORD must not use the .env.example placeholder.',
    );
  }
  const parsed = passwordPolicySchema.safeParse(rawPassword);
  if (!parsed.success) {
    const reasons = parsed.error.issues.map((i) => i.message).join('; ');
    throw new Error(`CAMPUSDESK_SEED_PASSWORD failed policy validation: ${reasons}`);
  }
  return parsed.data;
}

export async function seedSecureDatabase(
  db: DatabaseHandle,
  rawSeedPassword: string | undefined,
  nowMs: number = Date.now(),
): Promise<void> {
  const seedPassword = assertValidSeedPassword(rawSeedPassword);
  const passwordHash = await hashPassword(seedPassword);

  const nowIso = new Date(nowMs).toISOString();
  const daysAgo = (days: number): string =>
    new Date(nowMs - days * 24 * 60 * 60 * 1000).toISOString();
  const hoursAgo = (hours: number): string =>
    new Date(nowMs - hours * 60 * 60 * 1000).toISOString();

  runInImmediateTransaction(db, () => {
    const insertDept = db.prepare(`
      INSERT OR IGNORE INTO departments (id, code, name, is_active, created_at, updated_at)
      VALUES (?, ?, ?, 1, ?, ?)
    `);

    const departments = [
      [SEED_IDS.departments.CSE, 'CSE', 'Computer Science & Engineering'],
      [SEED_IDS.departments.ECE, 'ECE', 'Electronics & Communication Engineering'],
      [SEED_IDS.departments.FAC, 'FAC', 'Facilities & Infrastructure'],
      [SEED_IDS.departments.IT, 'IT', 'IT Support'],
    ] as const;

    for (const [id, code, name] of departments) {
      insertDept.run(id, code, name, daysAgo(30), daysAgo(30));
    }

    const insertCategory = db.prepare(`
      INSERT OR IGNORE INTO complaint_categories (id, name, is_active, created_at)
      VALUES (?, ?, 1, ?)
    `);

    const categories = [
      [SEED_IDS.categories.facilities, 'Facilities'],
      [SEED_IDS.categories.itSupport, 'IT Support'],
      [SEED_IDS.categories.academics, 'Academics'],
      [SEED_IDS.categories.administration, 'Administration'],
    ] as const;

    for (const [id, name] of categories) {
      insertCategory.run(id, name, daysAgo(30));
    }

    const insertUser = db.prepare(`
      INSERT OR IGNORE INTO users (
        id, email, display_name, password_hash, role, department_id,
        is_active, support_access_enabled, failed_login_attempts, lockout_until,
        created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?)
    `);

    const users = [
      [SEED_IDS.users.student1, 'student1@campus.edu', 'Alex Rivera', 'student', SEED_IDS.departments.CSE, 1, 0],
      [SEED_IDS.users.student2, 'student2@campus.edu', 'Maya Lin', 'student', SEED_IDS.departments.CSE, 1, 0],
      [SEED_IDS.users.student3, 'student3@campus.edu', 'Rohan Mehta', 'student', SEED_IDS.departments.ECE, 1, 0],
      [SEED_IDS.users.inactiveStudent, 'inactive.student@campus.edu', 'Jordan Blake', 'student', SEED_IDS.departments.CSE, 0, 0],
      [SEED_IDS.users.faculty1, 'faculty1@campus.edu', 'Dr. Priya Nair', 'faculty', SEED_IDS.departments.CSE, 1, 0],
      [SEED_IDS.users.faculty2, 'faculty2@campus.edu', 'Prof. Vikram Rao', 'faculty', SEED_IDS.departments.ECE, 1, 0],
      [SEED_IDS.users.faculty3, 'faculty3@campus.edu', 'Dr. Elena Vance', 'faculty', SEED_IDS.departments.CSE, 1, 0],
      [SEED_IDS.users.inactiveFaculty, 'inactive.faculty@campus.edu', 'Dr. Alan Mercer', 'faculty', SEED_IDS.departments.CSE, 0, 0],
      [SEED_IDS.users.hodCse, 'hod.cse@campus.edu', 'Dr. Kavita Sharma', 'hod', SEED_IDS.departments.CSE, 1, 0],
      [SEED_IDS.users.hodEce, 'hod.ece@campus.edu', 'Dr. Suresh Iyer', 'hod', SEED_IDS.departments.ECE, 1, 0],
      [SEED_IDS.users.admin, 'admin@campus.edu', 'System Administrator', 'admin', null, 1, 0],
      [SEED_IDS.users.adminSupport, 'admin.support@campus.edu', 'Support Administrator', 'admin', null, 1, 1],
    ] as const;

    for (const [id, email, displayName, role, deptId, isActive, supportEnabled] of users) {
      insertUser.run(
        id,
        email,
        displayName,
        passwordHash,
        role,
        deptId,
        isActive,
        supportEnabled,
        daysAgo(25),
        daysAgo(25),
      );
    }

    const insertComplaint = db.prepare(`
      INSERT OR IGNORE INTO complaints (
        id, ticket_ref, created_by, department_id, category_id, assigned_to,
        subject, description, priority, status, resolved_at, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const year = new Date(nowMs).getUTCFullYear();
    const ref = (seq: number): string => `CD-${String(year)}-${String(seq).padStart(4, '0')}`;

    const complaints = [
      [
        SEED_IDS.complaints.submitted,
        ref(1),
        SEED_IDS.users.student1,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.itSupport,
        null,
        'Lab 3 workstation network port disconnected',
        'Ethernet wall jack B-12 in CSE Lab 3 has physical damage and does not negotiate link during lab sessions.',
        'standard',
        'submitted',
        null,
        hoursAgo(6),
        hoursAgo(6),
      ],
      [
        SEED_IDS.complaints.triaged,
        ref(2),
        SEED_IDS.users.student1,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.facilities,
        null,
        'Seminar Hall A projector flicker issue',
        'The ceiling-mounted projector in CSE Seminar Hall A flickers intermittently after 15 minutes of continuous usage.',
        'high',
        'triaged',
        null,
        daysAgo(2),
        daysAgo(1),
      ],
      [
        SEED_IDS.complaints.assigned,
        ref(3),
        SEED_IDS.users.student1,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.itSupport,
        SEED_IDS.users.faculty1,
        'Department compiler server SSH timeout',
        'Connections to the CSE teaching compiler server drop every few minutes during evening practical exercises.',
        'standard',
        'assigned',
        null,
        daysAgo(3),
        daysAgo(2),
      ],
      [
        SEED_IDS.complaints.inProgress,
        ref(4),
        SEED_IDS.users.student2,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.academics,
        SEED_IDS.users.faculty1,
        'Missing lab evaluation rubric on portal',
        'The updated mid-semester assessment rubric for CS402 Systems Programming is missing from the student course page.',
        'urgent',
        'in_progress',
        null,
        daysAgo(4),
        hoursAgo(12),
      ],
      [
        SEED_IDS.complaints.resolvedRecent,
        ref(5),
        SEED_IDS.users.student1,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.itSupport,
        SEED_IDS.users.faculty1,
        'Wi-Fi access point outage in CSE Block 2',
        'Wireless access point on the second floor corridor of CSE Block 2 stopped broadcasting the campus SSID.',
        'high',
        'resolved',
        daysAgo(2),
        daysAgo(5),
        daysAgo(2),
      ],
      [
        SEED_IDS.complaints.resolvedExpired,
        ref(6),
        SEED_IDS.users.student2,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.facilities,
        SEED_IDS.users.faculty3,
        'Air conditioning vent noise in Lab 1',
        'Ceiling HVAC diffuser near row 4 in CSE Lab 1 emits loud rattling noise during lectures.',
        'low',
        'resolved',
        daysAgo(10),
        daysAgo(14),
        daysAgo(10),
      ],
      [
        SEED_IDS.complaints.closed,
        ref(7),
        SEED_IDS.users.student1,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.administration,
        SEED_IDS.users.faculty1,
        'Bonafide certificate pickup counter schedule',
        'Posted office hours for collecting signed bonafide certificates did not reflect the updated afternoon window.',
        'low',
        'closed',
        daysAgo(12),
        daysAgo(16),
        daysAgo(11),
      ],
      [
        SEED_IDS.complaints.reopenedEce,
        ref(8),
        SEED_IDS.users.student3,
        SEED_IDS.departments.ECE,
        SEED_IDS.categories.facilities,
        SEED_IDS.users.faculty2,
        'Oscilloscope bench power supply tripping',
        'Bench 4 DC power supply in ECE Instrumentation Lab trips under load after initial repair.',
        'high',
        'reopened',
        daysAgo(3),
        daysAgo(7),
        daysAgo(1),
      ],
      [
        SEED_IDS.complaints.reopenedCse,
        ref(9),
        SEED_IDS.users.student2,
        SEED_IDS.departments.CSE,
        SEED_IDS.categories.itSupport,
        SEED_IDS.users.faculty1,
        'Virtualization sandbox license server error',
        'VM sandbox portal returned a license exhaustion error again immediately after previous maintenance.',
        'standard',
        'reopened',
        daysAgo(1),
        daysAgo(6),
        hoursAgo(8),
      ],
    ] as const;

    for (const c of complaints) {
      insertComplaint.run(...c);
    }

    const insertComment = db.prepare(`
      INSERT OR IGNORE INTO complaint_comments (
        id, complaint_id, author_id, body, visibility, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const comments = [
      [
        '22222222-2222-4222-8222-000000000001',
        SEED_IDS.complaints.assigned,
        SEED_IDS.users.faculty1,
        'Assigned and scheduled switch port diagnostics for this afternoon.',
        'student_visible',
        daysAgo(2),
      ],
      [
        '22222222-2222-4222-8222-000000000002',
        SEED_IDS.complaints.assigned,
        SEED_IDS.users.hodCse,
        'Internal staff note: coordinate with network ops before rebooting rack switch.',
        'internal_staff',
        daysAgo(2),
      ],
      [
        '22222222-2222-4222-8222-000000000003',
        SEED_IDS.complaints.inProgress,
        SEED_IDS.users.faculty1,
        'Drafting updated rubric table with course coordinator.',
        'student_visible',
        hoursAgo(10),
      ],
      [
        '22222222-2222-4222-8222-000000000004',
        SEED_IDS.complaints.inProgress,
        SEED_IDS.users.faculty1,
        'Internal note: waiting on department chair sign-off for grading weights.',
        'internal_staff',
        hoursAgo(9),
      ],
      [
        '22222222-2222-4222-8222-000000000005',
        SEED_IDS.complaints.resolvedRecent,
        SEED_IDS.users.faculty1,
        'Replaced faulty PoE injector and verified Wi-Fi signal strength across corridor.',
        'student_visible',
        daysAgo(2),
      ],
      [
        '22222222-2222-4222-8222-000000000006',
        SEED_IDS.complaints.reopenedEce,
        SEED_IDS.users.faculty2,
        'Internal ECE note: order spare voltage regulator module from stores.',
        'internal_staff',
        daysAgo(1),
      ],
    ] as const;

    for (const cm of comments) {
      insertComment.run(...cm);
    }

    // Append-only table: check by ID before inserting to remain idempotent without triggering UPDATE/DELETE
    const checkHistoryExists = db.prepare(
      'SELECT 1 FROM complaint_status_history WHERE id = ? LIMIT 1',
    );
    const insertHistory = db.prepare(`
      INSERT INTO complaint_status_history (
        id, complaint_id, changed_by, old_status, new_status, reason, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const historyRows = [
      ['33333333-3333-4333-8333-000000000001', SEED_IDS.complaints.submitted, SEED_IDS.users.student1, null, 'submitted', null, hoursAgo(6)],
      ['33333333-3333-4333-8333-000000000002', SEED_IDS.complaints.triaged, SEED_IDS.users.student1, null, 'submitted', null, daysAgo(2)],
      ['33333333-3333-4333-8333-000000000003', SEED_IDS.complaints.triaged, SEED_IDS.users.hodCse, 'submitted', 'triaged', 'Verified AV issue in Seminar Hall A.', daysAgo(1)],
      ['33333333-3333-4333-8333-000000000004', SEED_IDS.complaints.assigned, SEED_IDS.users.student1, null, 'submitted', null, daysAgo(3)],
      ['33333333-3333-4333-8333-000000000005', SEED_IDS.complaints.assigned, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(2)],
      ['33333333-3333-4333-8333-000000000006', SEED_IDS.complaints.inProgress, SEED_IDS.users.student2, null, 'submitted', null, daysAgo(4)],
      ['33333333-3333-4333-8333-000000000007', SEED_IDS.complaints.inProgress, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(3)],
      ['33333333-3333-4333-8333-000000000008', SEED_IDS.complaints.inProgress, SEED_IDS.users.faculty1, 'assigned', 'in_progress', 'Started rubric review.', hoursAgo(12)],
      ['33333333-3333-4333-8333-000000000009', SEED_IDS.complaints.resolvedRecent, SEED_IDS.users.student1, null, 'submitted', null, daysAgo(5)],
      ['33333333-3333-4333-8333-000000000010', SEED_IDS.complaints.resolvedRecent, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(4)],
      ['33333333-3333-4333-8333-000000000011', SEED_IDS.complaints.resolvedRecent, SEED_IDS.users.faculty1, 'assigned', 'in_progress', null, daysAgo(3)],
      ['33333333-3333-4333-8333-000000000012', SEED_IDS.complaints.resolvedRecent, SEED_IDS.users.faculty1, 'in_progress', 'resolved', 'Replaced faulty PoE injector and restored wireless coverage.', daysAgo(2)],
      ['33333333-3333-4333-8333-000000000013', SEED_IDS.complaints.resolvedExpired, SEED_IDS.users.student2, null, 'submitted', null, daysAgo(14)],
      ['33333333-3333-4333-8333-000000000014', SEED_IDS.complaints.resolvedExpired, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(13)],
      ['33333333-3333-4333-8333-000000000015', SEED_IDS.complaints.resolvedExpired, SEED_IDS.users.faculty3, 'assigned', 'in_progress', null, daysAgo(12)],
      ['33333333-3333-4333-8333-000000000016', SEED_IDS.complaints.resolvedExpired, SEED_IDS.users.faculty3, 'in_progress', 'resolved', 'Rebalanced HVAC diffuser damper and tightened mounts.', daysAgo(10)],
      ['33333333-3333-4333-8333-000000000017', SEED_IDS.complaints.closed, SEED_IDS.users.student1, null, 'submitted', null, daysAgo(16)],
      ['33333333-3333-4333-8333-000000000018', SEED_IDS.complaints.closed, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(15)],
      ['33333333-3333-4333-8333-000000000019', SEED_IDS.complaints.closed, SEED_IDS.users.faculty1, 'assigned', 'in_progress', null, daysAgo(14)],
      ['33333333-3333-4333-8333-000000000020', SEED_IDS.complaints.closed, SEED_IDS.users.faculty1, 'in_progress', 'resolved', 'Updated posted office schedule notice.', daysAgo(12)],
      ['33333333-3333-4333-8333-000000000021', SEED_IDS.complaints.closed, SEED_IDS.users.student1, 'resolved', 'closed', 'Confirmed updated office hours are visible.', daysAgo(11)],
      ['33333333-3333-4333-8333-000000000022', SEED_IDS.complaints.reopenedEce, SEED_IDS.users.student3, null, 'submitted', null, daysAgo(7)],
      ['33333333-3333-4333-8333-000000000023', SEED_IDS.complaints.reopenedEce, SEED_IDS.users.hodEce, 'submitted', 'assigned', null, daysAgo(6)],
      ['33333333-3333-4333-8333-000000000024', SEED_IDS.complaints.reopenedEce, SEED_IDS.users.faculty2, 'assigned', 'in_progress', null, daysAgo(5)],
      ['33333333-3333-4333-8333-000000000025', SEED_IDS.complaints.reopenedEce, SEED_IDS.users.faculty2, 'in_progress', 'resolved', 'Replaced blown bench fuse.', daysAgo(3)],
      ['33333333-3333-4333-8333-000000000026', SEED_IDS.complaints.reopenedEce, SEED_IDS.users.student3, 'resolved', 'reopened', 'Fuse tripped again under 12V load.', daysAgo(1)],
      ['33333333-3333-4333-8333-000000000027', SEED_IDS.complaints.reopenedCse, SEED_IDS.users.student2, null, 'submitted', null, daysAgo(6)],
      ['33333333-3333-4333-8333-000000000028', SEED_IDS.complaints.reopenedCse, SEED_IDS.users.hodCse, 'submitted', 'assigned', null, daysAgo(5)],
      ['33333333-3333-4333-8333-000000000029', SEED_IDS.complaints.reopenedCse, SEED_IDS.users.faculty1, 'assigned', 'in_progress', null, daysAgo(3)],
      ['33333333-3333-4333-8333-000000000030', SEED_IDS.complaints.reopenedCse, SEED_IDS.users.faculty1, 'in_progress', 'resolved', 'Restarted license daemon.', daysAgo(1)],
      ['33333333-3333-4333-8333-000000000031', SEED_IDS.complaints.reopenedCse, SEED_IDS.users.student2, 'resolved', 'reopened', 'License checkout fails for concurrent batch.', hoursAgo(8)],
    ] as const;

    for (const h of historyRows) {
      if (!checkHistoryExists.get(h[0])) {
        insertHistory.run(...h);
      }
    }

    const insertNotification = db.prepare(`
      INSERT OR IGNORE INTO notifications (
        id, user_id, type, resource_id, message, read_at, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const notifications = [
      [
        '44444444-4444-4444-8444-000000000001',
        SEED_IDS.users.hodCse,
        'ticket_submitted',
        SEED_IDS.complaints.submitted,
        `New grievance ${ref(1)} submitted in CSE.`,
        null,
        hoursAgo(6),
      ],
      [
        '44444444-4444-4444-8444-000000000002',
        SEED_IDS.users.faculty1,
        'ticket_assigned',
        SEED_IDS.complaints.assigned,
        `Grievance ${ref(3)} has been assigned to you.`,
        daysAgo(1),
        daysAgo(2),
      ],
      [
        '44444444-4444-4444-8444-000000000003',
        SEED_IDS.users.student1,
        'status_changed',
        SEED_IDS.complaints.resolvedRecent,
        `Grievance ${ref(5)} status changed to resolved.`,
        null,
        daysAgo(2),
      ],
      [
        '44444444-4444-4444-8444-000000000004',
        SEED_IDS.users.student1,
        'comment_added',
        SEED_IDS.complaints.assigned,
        `New comment added on grievance ${ref(3)}.`,
        null,
        daysAgo(2),
      ],
      [
        '44444444-4444-4444-8444-000000000005',
        SEED_IDS.users.student2,
        'status_changed',
        SEED_IDS.complaints.inProgress,
        `Grievance ${ref(4)} status changed to in_progress.`,
        null,
        hoursAgo(12),
      ],
      [
        '44444444-4444-4444-8444-000000000006',
        SEED_IDS.users.hodEce,
        'status_changed',
        SEED_IDS.complaints.reopenedEce,
        `Grievance ${ref(8)} status changed to reopened.`,
        null,
        daysAgo(1),
      ],
    ] as const;

    for (const n of notifications) {
      insertNotification.run(...n);
    }

    const checkAuditExists = db.prepare('SELECT 1 FROM audit_events WHERE id = ? LIMIT 1');
    const insertAudit = db.prepare(`
      INSERT INTO audit_events (
        id, actor_user_id, action, target_type, target_id,
        request_id, outcome, metadata_minimized, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const auditRows = [
      [
        '55555555-5555-4555-8555-000000000001',
        SEED_IDS.users.student1,
        'COMPLAINT_CREATED',
        'complaint',
        SEED_IDS.complaints.submitted,
        '66666666-6666-4666-8666-000000000001',
        'SUCCESS',
        JSON.stringify({ ticketRef: ref(1), departmentId: SEED_IDS.departments.CSE }),
        hoursAgo(6),
      ],
      [
        '55555555-5555-4555-8555-000000000002',
        SEED_IDS.users.hodCse,
        'COMPLAINT_TRIAGED',
        'complaint',
        SEED_IDS.complaints.triaged,
        '66666666-6666-4666-8666-000000000002',
        'SUCCESS',
        JSON.stringify({ ticketRef: ref(2), oldStatus: 'submitted', newStatus: 'triaged' }),
        daysAgo(1),
      ],
      [
        '55555555-5555-4555-8555-000000000003',
        SEED_IDS.users.hodCse,
        'COMPLAINT_ASSIGNED',
        'complaint',
        SEED_IDS.complaints.assigned,
        '66666666-6666-4666-8666-000000000003',
        'SUCCESS',
        JSON.stringify({ ticketRef: ref(3), facultyId: SEED_IDS.users.faculty1 }),
        daysAgo(2),
      ],
      [
        '55555555-5555-4555-8555-000000000004',
        SEED_IDS.users.faculty1,
        'COMPLAINT_STATUS_CHANGED',
        'complaint',
        SEED_IDS.complaints.resolvedRecent,
        '66666666-6666-4666-8666-000000000004',
        'SUCCESS',
        JSON.stringify({ ticketRef: ref(5), oldStatus: 'in_progress', newStatus: 'resolved' }),
        daysAgo(2),
      ],
      [
        '55555555-5555-4555-8555-000000000005',
        SEED_IDS.users.admin,
        'AUTH_LOGIN_SUCCESS',
        'session',
        null,
        '66666666-6666-4666-8666-000000000005',
        'SUCCESS',
        JSON.stringify({ role: 'admin' }),
        nowIso,
      ],
    ] as const;

    for (const a of auditRows) {
      if (!checkAuditExists.get(a[0])) {
        insertAudit.run(...a);
      }
    }
  });
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  (async () => {
    loadEnvIfPresent();
    const targetDbPath =
      process.env.CAMPUSDESK_SECURE_DB_PATH ?? 'data/campusdesk-secure.db';
    const db = openDatabase(targetDbPath);
    try {
      runMigrations(db);
      await seedSecureDatabase(db, process.env.CAMPUSDESK_SEED_PASSWORD);
      console.log(`[db:seed:secure] Seeded synthetic secure fixtures at ${targetDbPath}.`);
    } finally {
      db.close();
    }
  })().catch((err) => {
    console.error(
      '[db:seed:secure] Seed failed:',
      err instanceof Error ? err.message : err,
    );
    process.exit(1);
  });
}
