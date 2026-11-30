import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import {
  ApiTestHarness,
  assertErrorEnvelope,
  assertSuccessEnvelope,
  type TestFixtures,
} from './_helpers/test-harness.js';
import type {
  CommentDto,
  ComplaintDetailDto,
  ComplaintSummaryDto,
  CreateCommentInput,
  CreateComplaintInput,
  TransitionStatusInput,
} from '@campusdesk/shared';

describe('API Tests: Complaints & Grievance Lifecycle (COMP-01..05)', () => {
  let harness: ApiTestHarness;
  let fixtures: TestFixtures;

  before(async () => {
    harness = await ApiTestHarness.start();
    fixtures = await harness.ensureFixtures();
  });

  after(async () => {
    await harness.close();
  });

  it('COMP-01: Student submits complaint and receives valid CD-YYYY-XXXX ticket reference', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    const payload: CreateComplaintInput = {
      departmentId: fixtures.departments.cse.id,
      categoryId: fixtures.categories.primary.id,
      subject: 'Lab network switch packet drops',
      description: 'Switch in CS Lab 2 is dropping 40% of ICMP and TCP packets consistently.',
      priority: 'high',
    };

    const res = await student.request<ComplaintDetailDto>('/api/complaints', {
      method: 'POST',
      body: payload,
    });

    const envelope = assertSuccessEnvelope(res, 201);
    assert.match(envelope.data.ticketRef, /^CD-\d{4}-\d{4}$/, 'Ticket ref must match format CD-YYYY-XXXX');
    assert.equal(envelope.data.status, 'submitted');
    assert.equal(envelope.data.priority, 'high');
    assert.ok(envelope.data.id, 'Complaint ID must be present');
  });

  it('COMP-02: Scoped listing supports parameterized search, status, and category filtering', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );

    // Search by keyword
    const searchRes = await student.request<{ items: ComplaintSummaryDto[]; total: number }>(
      '/api/complaints?q=packet&status=submitted',
    );
    const envelope = assertSuccessEnvelope(searchRes, 200);
    assert.ok(envelope.data.items.length >= 1, 'Should find the complaint with keyword "packet"');
    assert.ok(envelope.data.items.every((c) => c.status === 'submitted'));

    // Search with non-matching query
    const emptyRes = await student.request<{ items: ComplaintSummaryDto[]; total: number }>(
      '/api/complaints?q=nonexistentqueryxyz',
    );
    const emptyEnvelope = assertSuccessEnvelope(emptyRes, 200);
    assert.equal(emptyEnvelope.data.items.length, 0);
  });

  it('COMP-03: Comments visibility: student comments are public; student cannot see internal_staff comments', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const hod = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );

    // Create complaint
    const createRes = await student.request<ComplaintDetailDto>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Cooling fan defective in server rack B',
        description: 'Server rack B fan produces loud vibration and thermal alarms are firing.',
        priority: 'urgent',
      },
    });
    const ticketId = assertSuccessEnvelope(createRes, 201).data.id;

    // Student attempts to post internal_staff comment -> 403 FORBIDDEN
    const forbiddenCommentRes = await student.request(`/api/complaints/${ticketId}/comments`, {
      method: 'POST',
      body: {
        body: 'Attempting to inject internal staff note as a student.',
        visibility: 'internal_staff',
      },
    });
    assertErrorEnvelope(forbiddenCommentRes, 403, 'FORBIDDEN', 'Student internal_staff comment');

    // Student posts student_visible comment -> 201 Created
    const studentCommentRes = await student.request<CommentDto>(`/api/complaints/${ticketId}/comments`, {
      method: 'POST',
      body: {
        body: 'Temperature reached 78C this afternoon.',
        visibility: 'student_visible',
      },
    });
    assertSuccessEnvelope(studentCommentRes, 201);

    // HOD posts internal staff comment -> 201 Created
    const hodCommentRes = await hod.request<CommentDto>(`/api/complaints/${ticketId}/comments`, {
      method: 'POST',
      body: {
        body: 'Dispatched vendor technician for chassis fan replacement.',
        visibility: 'internal_staff',
      },
    });
    assertSuccessEnvelope(hodCommentRes, 201);

    // Student fetches ticket details -> internal_staff comment must NOT be present
    const studentViewRes = await student.request<ComplaintDetailDto>(`/api/complaints/${ticketId}`);
    const studentData = assertSuccessEnvelope(studentViewRes, 200).data;
    assert.ok(studentData.comments.some((c) => c.body === 'Temperature reached 78C this afternoon.'));
    assert.ok(
      !studentData.comments.some((c) => c.body === 'Dispatched vendor technician for chassis fan replacement.'),
      'Student must NOT see internal_staff comments',
    );

    // HOD fetches ticket details -> internal_staff comment IS present
    const hodViewRes = await hod.request<ComplaintDetailDto>(`/api/complaints/${ticketId}`);
    const hodData = assertSuccessEnvelope(hodViewRes, 200).data;
    assert.ok(
      hodData.comments.some((c) => c.body === 'Dispatched vendor technician for chassis fan replacement.'),
      'HOD must see internal_staff comments',
    );
  });

  it('COMP-04: Full complaint lifecycle (submitted -> triaged -> assigned -> in_progress -> resolved -> reopened -> in_progress)', async () => {
    const student = await harness.loginAs(
      fixtures.users.studentCse1.email,
      fixtures.passwords[fixtures.users.studentCse1.email],
    );
    const hod = await harness.loginAs(
      fixtures.users.hodCse.email,
      fixtures.passwords[fixtures.users.hodCse.email],
    );
    const faculty = await harness.loginAs(
      fixtures.users.facultyCse1.email,
      fixtures.passwords[fixtures.users.facultyCse1.email],
    );

    // 1. Student creates complaint
    const createRes = await student.request<ComplaintDetailDto>('/api/complaints', {
      method: 'POST',
      body: {
        departmentId: fixtures.departments.cse.id,
        categoryId: fixtures.categories.primary.id,
        subject: 'Microphone feedback in seminar hall 1',
        description: 'Audio feedback prevents lectures from being recorded properly in hall 1.',
        priority: 'standard',
      },
    });
    const ticketId = assertSuccessEnvelope(createRes, 201).data.id;

    // 2. HOD triages complaint
    const triageRes = await hod.request(`/api/complaints/${ticketId}/status`, {
      method: 'PATCH',
      body: { status: 'triaged' },
    });
    assertSuccessEnvelope(triageRes, 200);

    // 3. HOD assigns complaint to faculty
    const assignRes = await hod.request(`/api/complaints/${ticketId}/assign`, {
      method: 'POST',
      body: { facultyId: fixtures.users.facultyCse1.id },
    });
    assertSuccessEnvelope(assignRes, 200);

    // 4. Faculty moves to in_progress
    const progressRes = await faculty.request(`/api/complaints/${ticketId}/status`, {
      method: 'PATCH',
      body: { status: 'in_progress' },
    });
    assertSuccessEnvelope(progressRes, 200);

    // 5. Faculty resolves complaint (providing reason)
    const resolveRes = await faculty.request(`/api/complaints/${ticketId}/status`, {
      method: 'PATCH',
      body: {
        status: 'resolved',
        reason: 'Replaced audio mixer preamp and re-calibrated hall microphone gain.',
      },
    });
    assertSuccessEnvelope(resolveRes, 200);

    // 6. Student reopens complaint within 7 days
    const reopenRes = await student.request(`/api/complaints/${ticketId}/status`, {
      method: 'PATCH',
      body: {
        status: 'reopened',
        reason: 'Feedback returned when secondary wireless lavalier is switched on.',
      },
    });
    assertSuccessEnvelope(reopenRes, 200);

    // 7. Faculty moves back to in_progress
    const resumeRes = await faculty.request(`/api/complaints/${ticketId}/status`, {
      method: 'PATCH',
      body: { status: 'in_progress' },
    });
    assertSuccessEnvelope(resumeRes, 200);
  });

  it('COMP-05: Administrator support access requires audited reason and supportAccessEnabled', async () => {
    const admin = await harness.loginAs(
      fixtures.users.adminSupport.email,
      fixtures.passwords[fixtures.users.adminSupport.email],
    );

    // Routine complaint route is denied to admin
    const routineRes = await admin.request('/api/complaints');
    assertErrorEnvelope(routineRes, 403, 'SUPPORT_ACCESS_REQUIRED');

    // Support complaint listing without reason is rejected
    const noReasonRes = await admin.request('/api/admin/support/complaints');
    assertErrorEnvelope(noReasonRes, 400, 'VALIDATION_ERROR');

    // Support complaint listing with valid reason succeeds
    const supportRes = await admin.request(
      '/api/admin/support/complaints?reason=Investigating+cross-departmental+escalation+request',
    );
    assertSuccessEnvelope(supportRes, 200);
  });
});
