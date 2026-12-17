import { describe, expect, it } from 'vitest';
import { stripPII } from '../src/workflows/screening/stripPII.js';

const RESUME = `Aarav Sharma
Email: aarav.sharma@example.com | Phone: +91 98765 43210
LinkedIn: linkedin.com/in/aarav-sharma
Address: 22 MG Road, Gurgaon, Haryana 122001
Graduated 2019 with a B.Tech in Computer Science. Age: 27.
Marital Status: Single

Experience
Frontend Engineer - Acme Cloud (2021-2025)
- Built a React and TypeScript analytics dashboard used by 4,000 customers.
- Added Vitest and Playwright coverage, reducing UI regressions by 30%.`;

describe('stripPII', () => {
  const sanitized = stripPII(RESUME);

  it('removes email addresses and phone numbers', () => {
    expect(sanitized).not.toContain('aarav.sharma@example.com');
    expect(sanitized).not.toContain('98765');
    expect(sanitized).toContain('[EMAIL REDACTED]');
    expect(sanitized).toContain('[PHONE REDACTED]');
  });

  it('removes social profiles and street addresses', () => {
    expect(sanitized).not.toContain('linkedin.com/in/aarav-sharma');
    expect(sanitized).not.toContain('MG Road');
    expect(sanitized).toContain('[SOCIAL PROFILE REDACTED]');
    expect(sanitized).toContain('[ADDRESS REDACTED]');
  });

  it('removes age indicators, graduation years, and bias attributes', () => {
    expect(sanitized).not.toMatch(/Age:\s*27/i);
    expect(sanitized).not.toContain('2019');
    expect(sanitized).not.toContain('Marital');
  });

  it('preserves merit evidence such as employers, dates, and metrics', () => {
    expect(sanitized).toContain('React');
    expect(sanitized).toContain('TypeScript');
    expect(sanitized).toContain('Acme Cloud');
    expect(sanitized).toContain('2021-2025');
    expect(sanitized).toContain('4,000 customers');
    expect(sanitized).toContain('30%');
  });

  it('is idempotent enough for safety and handles empty input', () => {
    expect(stripPII(sanitized)).toBe(sanitized);
    expect(stripPII('')).toBe('');
  });

  it('does not redact ordinary short numbers and years', () => {
    const text = 'Worked from 2018 to 2021. Improved latency by 40% for 3 teams.';
    expect(stripPII(text)).toBe(text);
  });
});
