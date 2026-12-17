import { Type } from '@google/genai';
import { GetEmployeeLeaveBalanceArgsSchema } from '../schemas/hrCopilot.js';
import { EmployeeModel } from '../models/Employee.js';
import type { ToolDefinition } from './types.js';

export const getEmployeeLeaveBalanceTool: ToolDefinition = {
  name: 'getEmployeeLeaveBalance',
  declaration: {
    name: 'getEmployeeLeaveBalance',
    description:
      'Retrieve live employee state: name, role, department, probation status, and available Casual Leave (CL) and Earned Leave (EL) balances. Always call this before answering a leave-related question or applying for leave.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        employeeId: {
          type: Type.STRING,
          description: 'Employee identifier such as EMP-101 or EMP-102.',
        },
      },
      required: ['employeeId'],
    },
  },
  async execute(args) {
    const { employeeId } = GetEmployeeLeaveBalanceArgsSchema.parse(args);
    const employee = await EmployeeModel.findOne({ employeeId }).lean();

    if (!employee) {
      return { success: false, reason: `EMPLOYEE_NOT_FOUND: No employee exists with ID ${employeeId}.` };
    }

    return {
      success: true,
      employee: {
        employeeId: employee.employeeId,
        name: employee.name,
        role: employee.role,
        department: employee.department,
        onProbation: employee.onProbation,
        leaveBalance: employee.leaveBalance,
      },
    };
  },
};
