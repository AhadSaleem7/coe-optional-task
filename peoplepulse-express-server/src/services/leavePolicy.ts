import type { LeaveType } from '../schemas/hrCopilot.js';

export interface LeaveEmployeeSnapshot {
  employeeId: string;
  name: string;
  onProbation: boolean;
  leaveBalance: {
    CL: number;
    EL: number;
  };
}

export interface LeaveRequestInput {
  leaveType: LeaveType;
  days: number;
  startDate: string;
}

export type LeaveValidationResult =
  | { ok: true }
  | { ok: false; reason: string };

function startOfUtcDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function validateLeaveRequest(
  employee: LeaveEmployeeSnapshot,
  request: LeaveRequestInput,
  today: Date = new Date(),
): LeaveValidationResult {
  const { leaveType, days, startDate } = request;

  if (!Number.isInteger(days) || days <= 0) {
    return { ok: false, reason: 'POLICY_VIOLATION: Leave days must be a positive whole number.' };
  }

  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) {
    return {
      ok: false,
      reason: 'POLICY_VIOLATION: startDate must be a valid date in YYYY-MM-DD format.',
    };
  }

  if (leaveType === 'EL' && employee.onProbation) {
    return {
      ok: false,
      reason:
        'POLICY_VIOLATION: Employees on probation are eligible only for Casual Leave (CL) and cannot avail Earned Leave (EL).',
    };
  }

  if (leaveType === 'CL' && days > 2) {
    return {
      ok: false,
      reason:
        'POLICY_VIOLATION: Casual Leave (CL) is capped at 2 consecutive days per request.',
    };
  }

  if (days > employee.leaveBalance[leaveType]) {
    return {
      ok: false,
      reason: `POLICY_VIOLATION: Insufficient ${leaveType} balance. Available: ${employee.leaveBalance[leaveType]} day(s), requested: ${days} day(s).`,
    };
  }

  if (leaveType === 'EL' && days > 3) {
    const advanceDays = Math.floor((startOfUtcDay(start) - startOfUtcDay(today)) / 86_400_000);
    if (advanceDays < 7) {
      return {
        ok: false,
        reason:
          'POLICY_VIOLATION: Earned Leave (EL) requests exceeding 3 days require at least 7 days advance notice.',
      };
    }
  }

  return { ok: true };
}
