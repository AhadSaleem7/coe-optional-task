import { randomUUID } from 'node:crypto';
import { Type } from '@google/genai';
import { DraftInterviewInviteArgsSchema } from '../schemas/hrCopilot.js';
import { InterviewInviteModel } from '../models/InterviewInvite.js';
import type { ToolDefinition } from './types.js';

export const draftInterviewInviteTool: ToolDefinition = {
  name: 'draftInterviewInvite',
  declaration: {
    name: 'draftInterviewInvite',
    description:
      'Persist a pending interview invitation for a shortlisted candidate. This is an autonomous action triggered only after a SHORTLIST decision.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        candidateEmail: { type: Type.STRING },
        roleTitle: { type: Type.STRING },
        suggestedQuestions: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        matchScore: { type: Type.INTEGER },
      },
      required: ['candidateEmail', 'roleTitle', 'suggestedQuestions', 'matchScore'],
    },
  },
  async execute(args) {
    const payload = DraftInterviewInviteArgsSchema.parse(args);
    const inviteId = `INV-${randomUUID()}`;

    await InterviewInviteModel.create({
      inviteId,
      candidateEmail: payload.candidateEmail,
      roleTitle: payload.roleTitle,
      suggestedQuestions: payload.suggestedQuestions,
      matchScore: payload.matchScore,
      status: 'PENDING',
    });

    return {
      success: true,
      inviteId,
      status: 'PENDING',
      candidateEmail: payload.candidateEmail,
      roleTitle: payload.roleTitle,
      suggestedQuestions: payload.suggestedQuestions,
    };
  },
};
