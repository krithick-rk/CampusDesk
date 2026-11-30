import fs from 'node:fs';
import path from 'node:path';
import { hashPassword } from '../../../apps/api/src/utils/password.js';
import { migrateLabDatabase, openLabDatabase } from '../database/connection.js';

export const LAB_FIXTURES = {
  departments: {
    cse: 'a1b2c3d4-1111-4111-8111-000000000001',
    ece: 'a1b2c3d4-1111-4111-8111-000000000002',
  },
  categories: {
    facilities: 'b1b2c3d4-2222-4222-8222-000000000001',
    itSupport: 'b1b2c3d4-2222-4222-8222-000000000002',
    academics: 'b1b2c3d4-2222-4222-8222-000000000003',
  },
  users: {
    student1: 'c1f7b0e1-7c9b-4b2a-8801-000000000001',
    student2: 'c1f7b0e1-7c9b-4b2a-8801-000000000002',
    faculty1: 'd1d2d3d4-3333-4333-8333-000000000001',
    faculty2: 'd1d2d3d4-3333-4333-8333-000000000002',
    hodCse: 'e1e2e3e4-4444-4444-8444-000000000001',
    admin: 'f1f2f3f4-5555-4555-8555-000000000001',
  },
  complaints: {
    student1Complaint: '11111111-1111-4111-8111-000000000001',
    student2ForeignComplaint: '11111111-1111-4111-8111-000000000002',
    unassignedComplaint: '11111111-1111-4111-8111-000000000003',
    inProgressComplaint: '11111111-1111-4111-8111-000000000004',
  },
};

export async function seedLabDatabase(
  dbPath: string = 'data/campusdesk-lab.db',
  rawPassword?: string,
): Promise<void> {
  const seedPassword =
    rawPassword ||
    process.env.CAMPUSDESK_LAB_SEED_PASSWORD ||
    process.env.CAMPUSDESK_SEED_PASSWORD ||
    'LabPassword123!';

  const db = openLabDatabase(dbPath);
  migrateLabDatabase(db);

  const passwordHash = await hashPassword(seedPassword);
  const nowIso = new Date().toISOString();

  const insertDept = db.prepare(`
    INSERT OR IGNORE INTO departments (id, code, name, is_active, created_at, updated_at)
    VALUES (?, ?, ?, 1, ?, ?)
  `);

  const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO complaint_categories (id, name, is_active, created_at)
    VALUES (?, ?, 1, ?)
  `);

  const insertUser = db.prepare(`
    INSERT OR IGNORE INTO users (
      id, email, password_hash, display_name, role, department_id,
      is_active, support_access_enabled, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);

  const insertComplaint = db.prepare(`
    INSERT OR IGNORE INTO complaints (
      id, ticket_ref, created_by, department_id, category_id,
      assigned_to, subject, description, priority, status,
      resolved_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const checkStatusHistoryExists = db.prepare('SELECT 1 FROM complaint_status_history WHERE id = ? LIMIT 1');
  const insertStatusHistory = db.prepare(`
    INSERT INTO complaint_status_history (
      id, complaint_id, changed_by, old_status, new_status, reason, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const checkAuditExists = db.prepare('SELECT 1 FROM audit_events WHERE id = ? LIMIT 1');
  const insertAudit = db.prepare(`
    INSERT INTO audit_events (
      id, actor_user_id, action, target_type, target_id,
      request_id, outcome, metadata_minimized, created_at
    ) VALUES (?, ?, ?, ?, ?, 'lab-seed-req-001', 'SUCCESS', ?, ?)
  `);

  // Transactional population
  db.transaction(() => {
    // 1. Departments
    insertDept.run(LAB_FIXTURES.departments.cse, 'CSE', 'Computer Science and Engineering', nowIso, nowIso);
    insertDept.run(LAB_FIXTURES.departments.ece, 'ECE', 'Electronics and Communication Engineering', nowIso, nowIso);

    // 2. Categories
    insertCategory.run(LAB_FIXTURES.categories.facilities, 'Facilities & Maintenance', nowIso);
    insertCategory.run(LAB_FIXTURES.categories.itSupport, 'IT Support & Labs', nowIso);
    insertCategory.run(LAB_FIXTURES.categories.academics, 'Academic Services', nowIso);

    // 3. Users
    insertUser.run(
      LAB_FIXTURES.users.student1,
      'student1@campus.edu',
      passwordHash,
      'Student One (CSE)',
      'student',
      LAB_FIXTURES.departments.cse,
      0,
      nowIso,
      nowIso,
    );
    insertUser.run(
      LAB_FIXTURES.users.student2,
      'student2@campus.edu',
      passwordHash,
      'Student Two (CSE)',
      'student',
      LAB_FIXTURES.departments.cse,
      0,
      nowIso,
      nowIso,
    );
    insertUser.run(
      LAB_FIXTURES.users.faculty1,
      'faculty1@campus.edu',
      passwordHash,
      'Dr. Priya Nair (Faculty CSE)',
      'faculty',
      LAB_FIXTURES.departments.cse,
      0,
      nowIso,
      nowIso,
    );
    insertUser.run(
      LAB_FIXTURES.users.faculty2,
      'faculty2@campus.edu',
      passwordHash,
      'Prof. David Clark (Faculty ECE)',
      'faculty',
      LAB_FIXTURES.departments.ece,
      0,
      nowIso,
      nowIso,
    );
    insertUser.run(
      LAB_FIXTURES.users.hodCse,
      'hod.cse@campus.edu',
      passwordHash,
      'Prof. Alan Turing (HOD CSE)',
      'hod',
      LAB_FIXTURES.departments.cse,
      0,
      nowIso,
      nowIso,
    );
    insertUser.run(
      LAB_FIXTURES.users.admin,
      'admin@campus.edu',
      passwordHash,
      'Security Lab Administrator',
      'admin',
      null,
      1,
      nowIso,
      nowIso,
    );

    // 4. Complaints
    // Complaint 1 (Student 1)
    insertComplaint.run(
      LAB_FIXTURES.complaints.student1Complaint,
      'LAB-2026-0001',
      LAB_FIXTURES.users.student1,
      LAB_FIXTURES.departments.cse,
      LAB_FIXTURES.categories.itSupport,
      null,
      'Lab A Workstation Memory Fault',
      'Workstation A-14 in Linux Laboratory experiences reproducible memory faults during practical tests.',
      'high',
      'submitted',
      null,
      nowIso,
      nowIso,
    );
    if (!checkStatusHistoryExists.get('h1111111-1111-4111-8111-000000000001')) {
      insertStatusHistory.run(
        'h1111111-1111-4111-8111-000000000001',
        LAB_FIXTURES.complaints.student1Complaint,
        LAB_FIXTURES.users.student1,
        null,
        'submitted',
        'Initial student grievance intake.',
        nowIso,
      );
    }

    // Complaint 2 (Student 2 - BOLA/IDOR Target for Student 1)
    insertComplaint.run(
      LAB_FIXTURES.complaints.student2ForeignComplaint,
      'LAB-2026-0002',
      LAB_FIXTURES.users.student2,
      LAB_FIXTURES.departments.cse,
      LAB_FIXTURES.categories.itSupport,
      null,
      'Hostel WiFi Connectivity Issue',
      'Hostel Block 3 4th floor access point periodically drops DNS queries for internal repository mirrors.',
      'standard',
      'submitted',
      null,
      nowIso,
      nowIso,
    );
    if (!checkStatusHistoryExists.get('h1111111-1111-4111-8111-000000000002')) {
      insertStatusHistory.run(
        'h1111111-1111-4111-8111-000000000002',
        LAB_FIXTURES.complaints.student2ForeignComplaint,
        LAB_FIXTURES.users.student2,
        null,
        'submitted',
        'Initial student grievance intake.',
        nowIso,
      );
    }

    // Complaint 3 (Unassigned - BFLA Target for Student assignment)
    insertComplaint.run(
      LAB_FIXTURES.complaints.unassignedComplaint,
      'LAB-2026-0003',
      LAB_FIXTURES.users.student1,
      LAB_FIXTURES.departments.cse,
      LAB_FIXTURES.categories.facilities,
      null,
      'Library Study Room AC Defect',
      'Air conditioning unit in CSE digital library reading room is blowing hot air continuously.',
      'urgent',
      'submitted',
      null,
      nowIso,
      nowIso,
    );

    // Complaint 4 (In Progress)
    insertComplaint.run(
      LAB_FIXTURES.complaints.inProgressComplaint,
      'LAB-2026-0004',
      LAB_FIXTURES.users.student2,
      LAB_FIXTURES.departments.cse,
      LAB_FIXTURES.categories.facilities,
      LAB_FIXTURES.users.faculty1,
      'Projector Bulb Blown in Seminar Hall',
      'Main overhead projector in Seminar Hall 2 failed with burnt bulb indicator.',
      'standard',
      'in_progress',
      null,
      nowIso,
      nowIso,
    );

    // Initial audit log
    if (!checkAuditExists.get('a1111111-1111-4111-8111-000000000001')) {
      insertAudit.run(
        'a1111111-1111-4111-8111-000000000001',
        null,
        'LAB_DATABASE_SEEDED',
        'SYSTEM',
        null,
        '{"message":"Synthetic lab database fixtures seeded successfully"}',
        nowIso,
      );
    }
  })();

  db.close();
}

import { fileURLToPath } from 'node:url';

// Allow standalone CLI invocation: npx tsx lab/vulnerable/seed/seed-lab.ts
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedLabDatabase()
    .then(() => {
      console.log('[campusdesk-lab] Synthetic lab database successfully seeded at data/campusdesk-lab.db');
      process.exit(0);
    })
    .catch((err) => {
      console.error('[campusdesk-lab] Lab seed failed:', err);
      process.exit(1);
    });
}
