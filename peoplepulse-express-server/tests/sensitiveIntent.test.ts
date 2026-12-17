import { describe, expect, it } from 'vitest';
import { classifySensitiveIntent } from '../src/workflows/hrCopilot/sensitiveIntent.js';

describe('classifySensitiveIntent', () => {
  it('detects compensation discrepancies', () => {
    const result = classifySensitiveIntent(
      'I want to raise an inquiry into an offer letter salary discrepancy.',
    );
    expect(result.sensitive).toBe(true);
    expect(result.topic).toBe('Compensation discrepancy');
  });

  it('detects harassment and discrimination allegations', () => {
    expect(classifySensitiveIntent('A teammate keeps sending inappropriate messages.').sensitive).toBe(
      true,
    );
    expect(classifySensitiveIntent('I want to report discrimination in my team.').sensitive).toBe(
      true,
    );
  });

  it('detects disciplinary matters', () => {
    const result = classifySensitiveIntent('I received a warning letter yesterday.');
    expect(result.sensitive).toBe(true);
    expect(result.topic).toBe('Disciplinary matter');
  });

  it('detects manual policy exception requests', () => {
    const result = classifySensitiveIntent('Can you waive the 2-day casual leave cap for me?');
    expect(result.sensitive).toBe(true);
    expect(result.topic).toBe('Manual policy exception request');
  });

  it('does not flag routine leave and policy questions', () => {
    expect(classifySensitiveIntent('How many casual leaves do I have left?').sensitive).toBe(false);
    expect(classifySensitiveIntent('What is the hybrid work policy for Gurgaon?').sensitive).toBe(
      false,
    );
    expect(
      classifySensitiveIntent('What is the reimbursement policy for outstation interviews?')
        .sensitive,
    ).toBe(false);
  });
});
