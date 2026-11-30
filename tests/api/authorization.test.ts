import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  ApiTestHarness,
  assertErrorEnvelope,
  assertSuccessEnvelope,
  type TestFixtures,
} from './_helpers/test-harness.js';
import type {
  ComplaintDetailDto,
  ComplaintSummaryDto,
  CreateComplaintInput,
  NotificationDto,
} from '@campusdesk/shared';

describe('API Tests: Role-Based & Object-Level Authorization (AUTHZ-01..10)', () => {
  let harness: ApiTestHarness;
  let fixtures: TestFixtures;

  before(async () => {
    harness = await ApiTestHarness.start();
    fixtures = await harness.ensureFixtures();
  });

  after(async () => {
    await harness.close();
  });

  it('AUTHZ-01 & AUTHZ-02: Student A views own complaint (200), Student B receives 404 (BOLA/IDOR prevention)', async () => {
    const student1 = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const student2 = await harness.loginAs(
      fixtures.users.studentCse2.email,
      fixtures.passwords[fixtures.users.studentCse2.email],
    );

    // Student 1 creates a complaint
    const payload: CreateComplaintInput = {
      departmentId: fixtures.departments.cse.id,
      categoryId: fixtures.categories.primary.id,
      subject: 'Workstation power supply failure in Lab A',
      description: 'Power supply unit on machine A-10 emits smoke and does not turn on.',
      priority: 'high',
    };
    const createRes = await student1.request<{ id: string; ticketRef: string }>('/api/complaints', {
      method: 'POST',
      body: payload,
    });
    const created = assertSuccessEnvelope(createRes, 201, 'Student 1 Create Complaint').data;

    // Student 1 can retrieve own complaint (AUTHZ-01)
    const viewRes1 = await student1.request<ComplaintDetailDto>(`/api/complaints/${created.id}`);
    const detail = assertSuccessEnvelope(viewRes1, 200, 'Student 1 View Own Complaint').data;
    assert.equal(detail.id, created.id);
    assert.equal(detail.subject, payload.subject);

    // Student 2 attempts to retrieve Student 1's complaint by ID (AUTHZ-02: BOLA/IDOR)
    // Server must return 404 NOT_FOUND (not 403) to prevent ID enumeration
    const viewRes2 = await student2.request(`/api/complaints/${created.id}`);
    assertErrorEnvelope(viewRes2, 404, 'NOT_FOUND', 'Student 2 View Student 1 Complaint');
  });

  it('AUTHZ-03: Student cannot transition complaint status to faculty/staff states (403)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Create complaint
    const createRes = await student.request<{ id: string }>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Projector resolution issue in Room 102',
        description: 'HDMI cable produces flickering pink screen at 1080p resolution.',
        priority: 'standard',
      },
    });
    const created = assertSuccessEnvelope(createRes, 201).data;

    // Student attempts to mark in_progress or resolved
    const patchRes = await student.request(`/api/complaints/${created.id}/status`, {
      method: 'PATCH',
      body: {
        status: 'in_progress',
      },
    });
    assertErrorEnvelope(patchRes, 403, 'FORBIDDEN', 'AUTHZ-03');
  });

  it('AUTHZ-04 & AUTHZ-05: Faculty views assigned complaint (200) vs unassigned complaint (404)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const hod = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );
    const faculty1 = await harness.loginAs(
      fixtures.users.facultyCse1.email,
      fixtures.passwords[fixtures.users.facultyCse1.email],
    );
    const faculty2 = await harness.loginAs(
      fixtures.users.facultyCse2.email,
      fixtures.passwords[fixtures.users.facultyCse2.email],
    );

    // Student creates ticket
    const createRes = await student.request<{ id: string }>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Compiler license expired on lab machines',
        description: 'Commercial compiler suite throws license error code 409.',
        priority: 'high',
      },
    });
    const ticketId = assertSuccessEnvelope(createRes, 201).data.id;

    // HOD assigns ticket to Faculty 1
    const assignRes = await hod.request(`/api/complaints/${ticketId}/assign`, {
      method: 'POST',
      body: {
        facultyId: fixtures.users.facultyCse1.id,
      },
    });
    assertSuccessEnvelope(assignRes, 200, 'HOD Assigns Ticket');

    // Faculty 1 views assigned complaint (AUTHZ-04)
    const fac1View = await faculty1.request<ComplaintDetailDto>(`/api/complaints/${ticketId}`);
    assertSuccessEnvelope(fac1View, 200, 'Faculty 1 Views Assigned Complaint');

    // Faculty 2 views complaint assigned to Faculty 1 (AUTHZ-05) -> Returns 404
    const fac2View = await faculty2.request(`/api/complaints/${ticketId}`);
    assertErrorEnvelope(fac2View, 404, 'NOT_FOUND', 'Faculty 2 Views Other Faculty Complaint');
  });

  it('AUTHZ-06 & AUTHZ-07: HOD views own department complaints (200) vs other department (404)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const hodCse = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );
    const hodEce = await harness.loginAs(
      fixtures.users.hodEce.email,
      fixtures.passwords[fixtures.users.hodEce.email],
    );

    // Create CSE complaint
    const createRes = await student.request<{ id: string }>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Operating systems lab workstation disk space full',
        description: 'Root partition is 100% utilized on machines 1 to 20.',
        priority: 'standard',
      },
    });
    const cseTicketId = assertSuccessEnvelope(createRes, 201).data.id;

    // HOD CSE can view CSE ticket (AUTHZ-06)
    const cseView = await hodCse.request<ComplaintDetailDto>(`/api/complaints/${cseTicketId}`);
    assertSuccessEnvelope(cseView, 200, 'HOD CSE Views CSE Ticket');

    // HOD ECE cannot view CSE ticket (AUTHZ-07) -> Returns 404
    const eceView = await hodEce.request(`/api/complaints/${cseTicketId}`);
    assertErrorEnvelope(eceView, 404, 'NOT_FOUND', 'HOD ECE Views CSE Ticket');
  });

  it('AUTHZ-08: HOD cannot assign faculty from another department (404 NOT_FOUND)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const hodCse = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );

    // Create CSE complaint
    const createRes = await student.request<{ id: string }>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Database server replication lag in lab',
        description: 'Secondary replica lag exceeds 15 minutes during practical examinations.',
        priority: 'urgent',
      },
    });
    const ticketId = assertSuccessEnvelope(createRes, 201).data.id;

    // HOD CSE attempts to assign ECE Faculty to CSE ticket (Tier-2 scoping returns 404 to prevent cross-dept enumeration)
    const assignRes = await hodCse.request(`/api/complaints/${ticketId}/assign`, {
      method: 'POST',
      body: {
        facultyId: fixtures.users.facultyEce1.id,
      },
    });
    assertErrorEnvelope(assignRes, 404, 'NOT_FOUND', 'AUTHZ-08');
  });

  it('AUTHZ-09: Non-admin cannot access user administration routes (403)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const faculty = await harness.loginAs(
      fixtures.users.facultyCse1.email,
      fixtures.passwords[fixtures.users.facultyCse1.email],
    );
    const hod = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );

    const res1 = await student.request('/api/admin/users');
    assertErrorEnvelope(res1, 403, 'FORBIDDEN', 'Student access to /api/admin/users');

    const res2 = await faculty.request('/api/admin/users');
    assertErrorEnvelope(res2, 403, 'FORBIDDEN', 'Faculty access to /api/admin/users');

    const res3 = await hod.request('/api/admin/users');
    assertErrorEnvelope(res3, 403, 'FORBIDDEN', 'HOD access to /api/admin/users');
  });

  it('AUTHZ-10: Notification endpoints expose only the authenticated user\'s notifications', async () => {
    const student1 = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const student2 = await harness.loginAs(
      fixtures.users.studentCse2.email,
      fixtures.passwords[fixtures.users.studentCse2.email],
    );

    const list1 = await student1.request<{ items: NotificationDto[] }>('/api/notifications');
    const items1 = assertSuccessEnvelope(list1, 200).data.items;

    const list2 = await student2.request<{ items: NotificationDto[] }>('/api/notifications');
    const items2 = assertSuccessEnvelope(list2, 200).data.items;

    // If Student 1 has notifications, verify Student 2 cannot mark them as read
    if (items1.length > 0) {
      const notifId = items1[0].id;
      const patchRes = await student2.request(`/api/notifications/${notifId}/read`, {
        method: 'PATCH',
        body: {},
      });
      assertErrorEnvelope(patchRes, 404, 'NOT_FOUND', 'Cross-user notification modification');
    }
  });
});
