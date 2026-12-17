import { Type } from '@google/genai';
import { ApplyLeaveRequestArgsSchema } from '../schemas/hrCopilot.js';
import { EmployeeModel } from '../models/Employee.js';
import { LeaveRequestModel } from '../models/LeaveRequest.js';
import { validateLeaveRequest } from '../services/leavePolicy.js';
import type { ToolDefinition } from './types.js';

export const applyLeaveRequestTool: ToolDefinition = {
  name: 'applyLeaveRequest',
  declaration: {
    name: 'applyLeaveRequest',
    description:
      'Apply for employee leave after verifying policy and balance. This tool enforces company policy atomically and returns a machine-readable POLICY_VIOLATION reason when a request is not allowed. Never retry the same violating request; explain the reason and, when possible, suggest a compliant alternative.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        employeeId: {
          type: Type.STRING,
          description: 'Employee identifier such as EMP-101 or EMP-102.',
        },
        leaveType: {
          type: Type.STRING,
          enum: ['CL', 'EL'],
          description: 'CL for Casual Leave, EL for Earned Leave.',
        },
        days: {
          type: Type.INTEGER,
          description: 'Number of consecutive leave days requested.',
        },
        startDate: {
          type: Type.STRING,
          description: 'Start date in YYYY-MM-DD format.',
        },
      },
      required: ['employeeId', 'leaveType', 'days', 'startDate'],
    },
  },
  async execute(args) {
    const request = ApplyLeaveRequestArgsSchema.parse(args);
    const employee = await EmployeeModel.findOne({ employeeId: request.employeeId }).lean();

    if (!employee) {
      return { success: false, reason: `EMPLOYEE_NOT_FOUND: No employee exists with ID ${request.employeeId}.` };
    }

    const validation = validateLeaveRequest(employee, request);
    if (!validation.ok) {
      await LeaveRequestModel.create({
        employeeId: request.employeeId,
        leaveType: request.leaveType,
        days: request.days,
        startDate: request.startDate,
        status: 'REJECTED',
        reason: validation.reason,
      });
      return { success: false, reason: validation.reason };
    }

    // Re-check and decrement in one atomic operation so a concurrent request
    // cannot spend the same balance twice.
    const filter: Record<string, unknown> = {
      employeeId: request.employeeId,
      [`leaveBalance.${request.leaveType}`]: { $gte: request.days },
    };
    if (request.leaveType === 'EL') {
      filter.onProbation = false;
    }

    const updated = await EmployeeModel.findOneAndUpdate(
      filter,
      { $inc: { [`leaveBalance.${request.leaveType}`]: -request.days } },
      { new: true },
    ).lean();

    if (!updated) {
      const reason =
        'POLICY_VIOLATION: The leave balance changed while processing this request. Re-check the balance and try again.';
      await LeaveRequestModel.create({
        employeeId: request.employeeId,
        leaveType: request.leaveType,
        days: request.days,
        startDate: request.startDate,
        status: 'REJECTED',
        reason,
      });
      return { success: false, reason };
    }

    const leaveRequest = await LeaveRequestModel.create({
      employeeId: request.employeeId,
      leaveType: request.leaveType,
      days: request.days,
      startDate: request.startDate,
      status: 'APPLIED',
      reason: '',
    });

    return {
      success: true,
      requestId: leaveRequest.id,
      message: `${request.days} day(s) of ${request.leaveType} leave applied successfully.`,
      remainingBalance: updated.leaveBalance,
    };
  },
};
