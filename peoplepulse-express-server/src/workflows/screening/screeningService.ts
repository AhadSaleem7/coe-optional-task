import { Type, type Schema } from '@google/genai';
import {
  ScreeningEvaluationSchema,
  deriveDecision,
  extractRoleTitle,
  type ScreenCandidateRequest,
  type ScreeningEvaluation,
} from '../../schemas/screening.js';
import { generateStructured, type LlmUsage } from '../../services/gemini.js';
import { draftInterviewInviteTool } from '../../tools/draftInterviewInvite.js';
import { stripPII } from './stripPII.js';
import { SCREENING_SYSTEM_PROMPT, buildScreeningPrompt } from './prompt.js';

export const screeningResponseSchema: Schema = {
  type: Type.OBJECT,
  properties: {
    reasoningStepByStep: {
      type: Type.STRING,
      description:
        'Evidence-based chain of reasoning. Identify verified evidence for each match and unverified must-haves before scoring.',
    },
    matchScore: {
      type: Type.INTEGER,
      minimum: 0,
      maximum: 100,
      description: 'Overall evidence-based match score.',
    },
    matchedSkills: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Skills confirmed by concrete resume evidence.',
    },
    missingMustHaves: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Must-have requirements that are absent or unverified.',
    },
    interviewQuestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Exactly 3 targeted technical interview questions.',
    },
    decision: {
      type: Type.STRING,
      enum: ['SHORTLIST', 'HOLD', 'REJECT'],
    },
  },
  required: [
    'reasoningStepByStep',
    'matchScore',
    'matchedSkills',
    'missingMustHaves',
    'interviewQuestions',
    'decision',
  ],
  propertyOrdering: [
    'reasoningStepByStep',
    'matchScore',
    'matchedSkills',
    'missingMustHaves',
    'interviewQuestions',
    'decision',
  ],
};

export interface ScreeningInvite {
  inviteId: string;
  status: string;
  candidateEmail: string;
  roleTitle: string;
  suggestedQuestions: string[];
}

export interface ScreeningResult {
  evaluation: ScreeningEvaluation;
  sanitizedResume: string;
  invite: ScreeningInvite | null;
  usage: LlmUsage;
  modelAttempts: number;
}

export async function screenCandidate(input: ScreenCandidateRequest): Promise<ScreeningResult> {
  const sanitizedResume = stripPII(input.resumeText);

  const generation = await generateStructured({
    system: SCREENING_SYSTEM_PROMPT,
    user: buildScreeningPrompt({
      jobDescription: input.jobDescription,
      sanitizedResume,
    }),
    schema: ScreeningEvaluationSchema,
    responseSchema: screeningResponseSchema,
    temperature: 0.15,
    maxOutputTokens: 2500,
  });

  const evaluation: ScreeningEvaluation = {
    ...generation.data,
    // The assignment ties the decision to the score. Enforce that invariant
    // instead of trusting a potentially inconsistent model decision.
    decision: deriveDecision(generation.data.matchScore),
  };

  let invite: ScreeningInvite | null = null;

  if (evaluation.decision === 'SHORTLIST') {
    const roleTitle = extractRoleTitle(input.jobDescription);
    const result = (await draftInterviewInviteTool.execute(
      {
        candidateEmail: input.candidateEmail,
        roleTitle,
        suggestedQuestions: evaluation.interviewQuestions,
        matchScore: evaluation.matchScore,
      },
      { employeeId: 'SYSTEM', citations: [] },
    )) as {
      inviteId: string;
      status: string;
      candidateEmail: string;
      roleTitle: string;
      suggestedQuestions: string[];
    };

    invite = {
      inviteId: result.inviteId,
      status: result.status,
      candidateEmail: result.candidateEmail,
      roleTitle: result.roleTitle,
      suggestedQuestions: result.suggestedQuestions,
    };
  }

  return {
    evaluation,
    sanitizedResume,
    invite,
    usage: generation.usage,
    modelAttempts: generation.attempts,
  };
}
