import { randomUUID } from 'node:crypto';
import { Type } from '@google/genai';
import { EscalateToHrPartnerArgsSchema } from '../schemas/hrCopilot.js';
import { EscalationModel } from '../models/Escalation.js';
import type { ToolDefinition } from './types.js';

export const escalateToHrPartnerTool: ToolDefinition = {
  name: 'escalateToHrPartner',
  declaration: {
    name: 'escalateToHrPartner',
    description:
      'Escalate a sensitive personnel matter or explicit manual policy exception to a human People Ops partner. Use for compensation discrepancies, harassment or discrimination allegations, disciplinary matters, or requests to waive/override policy. Do not use this for routine policy questions.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        employeeId: {
          type: Type.STRING,
          description: 'Employee identifier such as EMP-101 or EMP-102.',
        },
        topic: {
          type: Type.STRING,
          description: 'Short category for the escalation, for example "Compensation discrepancy".',
        },
        summary: {
          type: Type.STRING,
          description: 'Neutral summary of the employee concern and what they are asking for.',
        },
      },
      required: ['employeeId', 'topic', 'summary'],
    },
  },
  async execute(args) {
    const payload = EscalateToHrPartnerArgsSchema.parse(args);
    const escalationId = `ESC-${randomUUID()}`;

    await EscalationModel.create({
      escalationId,
      employeeId: payload.employeeId,
      topic: payload.topic,
      summary: payload.summary,
      status: 'OPEN',
    });

    return {
      success: true,
      escalationId,
      status: 'ESCALATED',
      message: 'A People Ops partner will review this matter confidentially.',
    };
  },
};
