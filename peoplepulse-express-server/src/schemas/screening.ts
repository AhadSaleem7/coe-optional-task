import { z } from 'zod';

export const ScreenCandidateRequestSchema = z.object({
  jobDescription: z
    .string()
    .trim()
    .min(30, 'jobDescription must contain at least 30 characters.')
    .max(12000, 'jobDescription is too long.'),
  resumeText: z
    .string()
    .trim()
    .min(30, 'resumeText must contain at least 30 characters.')
    .max(20000, 'resumeText is too long.'),
  candidateEmail: z.string().trim().email('candidateEmail must be a valid email address.'),
});

export type ScreenCandidateRequest = z.infer<typeof ScreenCandidateRequestSchema>;

export const ScreeningEvaluationSchema = z.object({
  reasoningStepByStep: z
    .string()
    .min(20, 'reasoningStepByStep must explain the evidence used for the score.'),
  matchScore: z.number().int().min(0).max(100),
  matchedSkills: z.array(z.string().min(1)).default([]),
  missingMustHaves: z.array(z.string().min(1)).default([]),
  interviewQuestions: z
    .array(z.string().min(1))
    .length(3, 'Exactly 3 interview questions are required.'),
  decision: z.enum(['SHORTLIST', 'HOLD', 'REJECT']),
});

export type ScreeningEvaluation = z.infer<typeof ScreeningEvaluationSchema>;

export type ScreeningDecision = ScreeningEvaluation['decision'];

export function deriveDecision(matchScore: number): ScreeningDecision {
  if (matchScore >= 75) return 'SHORTLIST';
  if (matchScore < 50) return 'REJECT';
  return 'HOLD';
}

export function extractRoleTitle(jobDescription: string): string {
  const firstLine = jobDescription
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.length > 0);

  const cleaned = (firstLine ?? 'Open Role')
    .replace(/^job\s*(title|description)\s*[:\-]\s*/i, '')
    .replace(/^role\s*[:\-]\s*/i, '')
    .trim();

  return (cleaned || 'Open Role').slice(0, 120);
}
