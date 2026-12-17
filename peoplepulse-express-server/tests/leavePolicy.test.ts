import { describe, expect, it } from 'vitest';
import { validateLeaveRequest, type LeaveEmployeeSnapshot } from '../src/services/leavePolicy.js';

const CONFIRMED: LeaveEmployeeSnapshot = {
  employeeId: 'EMP-101',
  name: 'Aarav Sharma',
  onProbation: false,
  leaveBalance: { CL: 3, EL: 10 },
};

const PROBATION: LeaveEmployeeSnapshot = {
  employeeId: 'EMP-102',
  name: 'Meera Nair',
  onProbation: true,
  leaveBalance: { CL: 2, EL: 0 },
};

const TODAY = new Date('2026-12-16T09:00:00.000Z');

function daysFromToday(days: number): string {
  const date = new Date(TODAY);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

describe('validateLeaveRequest', () => {
  it('enforces the 2-day Casual Leave cap', () => {
    const result = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'CL', days: 3, startDate: daysFromToday(2) },
      TODAY,
    );
    expect(result).toEqual({
      ok: false,
      reason: expect.stringContaining('capped at 2 consecutive days'),
    });
  });

  it('allows a 2-day Casual Leave request', () => {
    const result = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'CL', days: 2, startDate: daysFromToday(2) },
      TODAY,
    );
    expect(result.ok).toBe(true);
  });

  it('blocks Earned Leave for employees on probation', () => {
    const result = validateLeaveRequest(
      PROBATION,
      { leaveType: 'EL', days: 1, startDate: daysFromToday(10) },
      TODAY,
    );
    expect(result).toEqual({
      ok: false,
      reason: expect.stringContaining('on probation'),
    });
  });

  it('blocks requests that exceed the available balance', () => {
    const result = validateLeaveRequest(
      { ...CONFIRMED, leaveBalance: { CL: 1, EL: 10 } },
      { leaveType: 'CL', days: 2, startDate: daysFromToday(2) },
      TODAY,
    );
    expect(result).toEqual({
      ok: false,
      reason: expect.stringContaining('Insufficient CL balance'),
    });
  });

  it('requires 7 days notice for Earned Leave longer than 3 days', () => {
    const tooSoon = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'EL', days: 4, startDate: daysFromToday(3) },
      TODAY,
    );
    expect(tooSoon).toEqual({
      ok: false,
      reason: expect.stringContaining('7 days advance notice'),
    });

    const compliant = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'EL', days: 4, startDate: daysFromToday(10) },
      TODAY,
    );
    expect(compliant.ok).toBe(true);
  });

  it('does not apply the notice rule to Earned Leave of 3 days or fewer', () => {
    const result = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'EL', days: 3, startDate: daysFromToday(1) },
      TODAY,
    );
    expect(result.ok).toBe(true);
  });

  it('rejects non-positive and fractional day counts', () => {
    for (const days of [0, -1, 1.5]) {
      const result = validateLeaveRequest(
        CONFIRMED,
        { leaveType: 'CL', days, startDate: daysFromToday(2) },
        TODAY,
      );
      expect(result.ok).toBe(false);
    }
  });

  it('rejects an invalid start date', () => {
    const result = validateLeaveRequest(
      CONFIRMED,
      { leaveType: 'CL', days: 1, startDate: 'not-a-date' },
      TODAY,
    );
    expect(result).toEqual({
      ok: false,
      reason: expect.stringContaining('valid date'),
    });
  });
});
