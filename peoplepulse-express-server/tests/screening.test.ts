import { describe, expect, it } from 'vitest';
import {
  ScreenCandidateRequestSchema,
  ScreeningEvaluationSchema,
  deriveDecision,
  extractRoleTitle,
} from '../src/schemas/screening.js';

const VALID_EVALUATION = {
  reasoningStepByStep:
    'The resume shows a React and TypeScript dashboard used by 4,000 customers, which is concrete evidence.',
  matchScore: 82,
  matchedSkills: ['React', 'TypeScript'],
  missingMustHaves: ['Accessibility'],
  interviewQuestions: ['Q1', 'Q2', 'Q3'],
  decision: 'SHORTLIST' as const,
};

describe('deriveDecision', () => {
  it('follows the score bands', () => {
    expect(deriveDecision(100)).toBe('SHORTLIST');
    expect(deriveDecision(75)).toBe('SHORTLIST');
    expect(deriveDecision(74)).toBe('HOLD');
    expect(deriveDecision(50)).toBe('HOLD');
    expect(deriveDecision(49)).toBe('REJECT');
    expect(deriveDecision(0)).toBe('REJECT');
  });
});

describe('extractRoleTitle', () => {
  it('uses the first non-empty line and strips role prefixes', () => {
    expect(extractRoleTitle('\nRole: Senior Frontend Engineer\nMore text')).toBe(
      'Senior Frontend Engineer',
    );
    expect(extractRoleTitle('Job Title: Backend Engineer')).toBe('Backend Engineer');
  });

  it('falls back to a default title', () => {
    expect(extractRoleTitle('   ')).toBe('Open Role');
  });
});

describe('ScreenCandidateRequestSchema', () => {
  const valid = {
    jobDescription: 'Senior Frontend Engineer with React, TypeScript, and testing experience.',
    resumeText: 'Built a React and TypeScript dashboard used by 4,000 customers.',
    candidateEmail: 'candidate@example.com',
  };

  it('accepts a valid request', () => {
    expect(ScreenCandidateRequestSchema.parse(valid)).toEqual({
      ...valid,
      jobDescription: valid.jobDescription.trim(),
      resumeText: valid.resumeText.trim(),
    });
  });

  it('rejects malformed input', () => {
    expect(() => ScreenCandidateRequestSchema.parse({ ...valid, candidateEmail: 'nope' })).toThrow();
    expect(() => ScreenCandidateRequestSchema.parse({ ...valid, resumeText: 'too short' })).toThrow();
    expect(() => ScreenCandidateRequestSchema.parse({ ...valid, jobDescription: '' })).toThrow();
  });
});

describe('ScreeningEvaluationSchema', () => {
  it('requires exactly three interview questions', () => {
    expect(ScreeningEvaluationSchema.parse(VALID_EVALUATION).interviewQuestions).toHaveLength(3);
    expect(() =>
      ScreeningEvaluationSchema.parse({
        ...VALID_EVALUATION,
        interviewQuestions: ['Q1', 'Q2'],
      }),
    ).toThrow();
  });

  it('rejects out-of-range scores and unknown decisions', () => {
    expect(() => ScreeningEvaluationSchema.parse({ ...VALID_EVALUATION, matchScore: 101 })).toThrow();
    expect(() =>
      ScreeningEvaluationSchema.parse({ ...VALID_EVALUATION, decision: 'MAYBE' }),
    ).toThrow();
  });
});
