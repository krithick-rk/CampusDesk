import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  ALLOWED_STATUS_TRANSITIONS,
  canRoleRequestTargetStatus,
  COMPLAINT_STATUSES,
  isDirectAssignedStatusPayload,
  isTransitionAllowed,
  isTransitionAllowedViaStatusEndpoint,
  isWithinReopenWindow,
  REOPEN_WINDOW_DAYS,
  REOPEN_WINDOW_MS,
  ROLE_ALLOWED_STATUS_TARGETS,
  STATUS_ENDPOINT_TRANSITIONS,
  TRANSITIONABLE_STATUSES,
  USER_ROLES,
  type ComplaintStatus,
  type TransitionableComplaintStatus,
  type UserRole,
} from '@campusdesk/shared';

describe('FLOW-01 / FLOW-02: Complaint State Machine & Reopen Window', () => {
  it('verifies all 7x7 pairs in ALLOWED_STATUS_TRANSITIONS via isTransitionAllowed', () => {
    const expectedAllowed: Record<ComplaintStatus, readonly ComplaintStatus[]> = {
      submitted: ['triaged', 'assigned', 'closed'],
      triaged: ['assigned', 'closed'],
      assigned: ['in_progress'],
      in_progress: ['resolved'],
      resolved: ['closed', 'reopened'],
      reopened: ['assigned', 'in_progress'],
      closed: [],
    };

    assert.equal(COMPLAINT_STATUSES.length, 7);
    assert.deepEqual(ALLOWED_STATUS_TRANSITIONS, expectedAllowed);

    for (const fromStatus of COMPLAINT_STATUSES) {
      for (const toStatus of COMPLAINT_STATUSES) {
        const expected = expectedAllowed[fromStatus].includes(toStatus);
        assert.equal(
          isTransitionAllowed(fromStatus, toStatus),
          expected,
          `Unexpected ALLOWED_STATUS_TRANSITIONS result for ${fromStatus} -> ${toStatus}`,
        );
      }
    }

    // Closed is strictly terminal
    for (const toStatus of COMPLAINT_STATUSES) {
      assert.equal(isTransitionAllowed('closed', toStatus), false);
    }
  });

  it('verifies all 7x5 pairs in STATUS_ENDPOINT_TRANSITIONS and excludes assigned/submitted', () => {
    const expectedEndpoint: Record<
      ComplaintStatus,
      readonly TransitionableComplaintStatus[]
    > = {
      submitted: ['triaged', 'closed'],
      triaged: ['closed'],
      assigned: ['in_progress'],
      in_progress: ['resolved'],
      resolved: ['closed', 'reopened'],
      reopened: ['in_progress'],
      closed: [],
    };

    assert.equal(TRANSITIONABLE_STATUSES.length, 5);
    assert.equal(
      (TRANSITIONABLE_STATUSES as readonly string[]).includes('assigned'),
      false,
    );
    assert.equal(
      (TRANSITIONABLE_STATUSES as readonly string[]).includes('submitted'),
      false,
    );
    assert.deepEqual(STATUS_ENDPOINT_TRANSITIONS, expectedEndpoint);

    for (const fromStatus of COMPLAINT_STATUSES) {
      assert.equal(
        (STATUS_ENDPOINT_TRANSITIONS[fromStatus] as readonly string[]).includes(
          'assigned',
        ),
        false,
        `STATUS_ENDPOINT_TRANSITIONS[${fromStatus}] must never allow 'assigned'`,
      );

      for (const toStatus of TRANSITIONABLE_STATUSES) {
        const expected = expectedEndpoint[fromStatus].includes(toStatus);
        assert.equal(
          isTransitionAllowedViaStatusEndpoint(fromStatus, toStatus),
          expected,
          `Unexpected STATUS_ENDPOINT_TRANSITIONS result for ${fromStatus} -> ${toStatus}`,
        );
      }
    }

    assert.equal(isDirectAssignedStatusPayload({ status: 'assigned' }), true);
  });

  it('verifies all 4x5 pairs in ROLE_ALLOWED_STATUS_TARGETS via canRoleRequestTargetStatus', () => {
    const expectedRoleTargets: Record<
      UserRole,
      readonly TransitionableComplaintStatus[]
    > = {
      student: ['closed', 'reopened'],
      faculty: ['in_progress', 'resolved'],
      hod: ['triaged', 'in_progress', 'resolved', 'closed'],
      admin: [],
    };

    assert.equal(USER_ROLES.length, 4);
    assert.deepEqual(ROLE_ALLOWED_STATUS_TARGETS, expectedRoleTargets);

    for (const role of USER_ROLES) {
      for (const target of TRANSITIONABLE_STATUSES) {
        const expected = expectedRoleTargets[role].includes(target);
        assert.equal(
          canRoleRequestTargetStatus(role, target),
          expected,
          `Unexpected ROLE_ALLOWED_STATUS_TARGETS result for ${role} -> ${target}`,
        );
      }
    }
  });

  it('enforces the exact 7-day reopen window boundary in isWithinReopenWindow', () => {
    assert.equal(REOPEN_WINDOW_DAYS, 7);
    assert.equal(REOPEN_WINDOW_MS, 7 * 24 * 60 * 60 * 1000);

    const resolvedIso = '2026-11-01T12:00:00.000Z';
    const resolvedMs = Date.parse(resolvedIso);

    // 0ms elapsed -> within window
    assert.equal(isWithinReopenWindow(resolvedIso, resolvedMs), true);
    // 7d - 1ms -> within window
    assert.equal(
      isWithinReopenWindow(resolvedIso, resolvedMs + REOPEN_WINDOW_MS - 1),
      true,
    );
    // Exact 7d -> within window (<= REOPEN_WINDOW_MS)
    assert.equal(
      isWithinReopenWindow(resolvedIso, resolvedMs + REOPEN_WINDOW_MS),
      true,
    );
    // 7d + 1ms -> expired
    assert.equal(
      isWithinReopenWindow(resolvedIso, resolvedMs + REOPEN_WINDOW_MS + 1),
      false,
    );
    // Negative elapsed time (future resolved_at) -> rejected
    assert.equal(isWithinReopenWindow(resolvedIso, resolvedMs - 1), false);

    // Missing / malformed inputs -> rejected
    assert.equal(isWithinReopenWindow(null, resolvedMs), false);
    assert.equal(isWithinReopenWindow(undefined, resolvedMs), false);
    assert.equal(isWithinReopenWindow('', resolvedMs), false);
    assert.equal(isWithinReopenWindow('not-a-timestamp', resolvedMs), false);
  });
});
