import { z } from 'zod';

const employeeIdSchema = z
  .string()
  .trim()
  .regex(/^EMP-\d{3}$/, 'employeeId must look like EMP-101.');

export const HrCopilotRequestSchema = z.object({
  employeeId: employeeIdSchema,
  message: z
    .string()
    .trim()
    .min(2, 'message is too short.')
    .max(4000, 'message is too long.'),
});

export type HrCopilotRequest = z.infer<typeof HrCopilotRequestSchema>;

export const LeaveTypeSchema = z.enum(['CL', 'EL']);

export const SearchHrPoliciesArgsSchema = z.object({
  query: z.string().trim().min(2),
});

export const GetEmployeeLeaveBalanceArgsSchema = z.object({
  employeeId: employeeIdSchema,
});

export const ApplyLeaveRequestArgsSchema = z.object({
  employeeId: employeeIdSchema,
  leaveType: LeaveTypeSchema,
  days: z.number().int().min(1).max(60),
  startDate: z.string().trim().min(1),
});

export const EscalateToHrPartnerArgsSchema = z.object({
  employeeId: employeeIdSchema,
  topic: z.string().trim().min(2).max(200),
  summary: z.string().trim().min(2).max(2000),
});

export const DraftInterviewInviteArgsSchema = z.object({
  candidateEmail: z.string().trim().email(),
  roleTitle: z.string().trim().min(2).max(200),
  suggestedQuestions: z.array(z.string().trim().min(1)).length(3),
  matchScore: z.number().int().min(0).max(100),
});

export type LeaveType = z.infer<typeof LeaveTypeSchema>;
