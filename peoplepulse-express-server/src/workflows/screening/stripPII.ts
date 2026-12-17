/**
 * Deterministic PII removal for resume screening.
 *
 * The goal is not to perfectly anonymise every possible document, but to
 * remove the categories called out by the assignment before any text reaches
 * the LLM: phone numbers, addresses, graduation years, age indicators,
 * identifying social handles, and contact email addresses.
 *
 * The function is intentionally conservative. It preserves project names,
 * employers, technologies, dates of employment, and other merit evidence.
 */

const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

const SOCIAL_PROFILE_PATTERN =
  /(?:https?:\/\/)?(?:www\.)?(?:linkedin\.com|github\.com|gitlab\.com|twitter\.com|x\.com|instagram\.com|facebook\.com|medium\.com|behance\.net|dribbble\.com)\/[^\s,;)]+/gi;

const SOCIAL_HANDLE_PATTERN = /(?<![\w@])@[A-Za-z0-9_][A-Za-z0-9_.-]{1,}/g;

const AGE_PATTERNS: RegExp[] = [
  /\b(?:age|aged)\s*[:\-]?\s*\d{1,2}\b/gi,
  /\b\d{1,2}\s*(?:years?|yrs?)\s*(?:of\s*age|old)\b/gi,
  /\b(?:d\.?o\.?b\.?|date\s+of\s+birth)\s*[:\-]?\s*[^\n,;]+/gi,
];

const GRADUATION_YEAR_PATTERNS: RegExp[] = [
  /\b(?:graduated|graduation|passing|passed\s+out|batch|class\s+of)\b[^.\n]{0,60}\b(?:19|20)\d{2}\b/gi,
  /\b(?:b\.?tech|b\.?e\.?|b\.?sc|b\.?c\.?a|m\.?tech|m\.?e\.?|m\.?sc|m\.?c\.?a|mba|ph\.?d|university|college|institute)\b[^.\n]{0,60}\b(?:19|20)\d{2}\b/gi,
];

const ADDRESS_LINE_KEYWORDS =
  /\b(?:address|residence|residing|street|st\.|road|rd\.|lane|ln\.|avenue|ave\.|drive|dr\.|boulevard|blvd|apartment|apt\.?|flat|floor|sector|block|locality|pin\s*code|postal\s*code|zip\s*code|pincode|zip)\b/i;

const ADDRESS_PATTERN =
  /\b\d{1,5}[A-Za-z]?[\s,.-]+(?:street|st\.?|road|rd\.?|lane|ln\.?|avenue|ave\.?|drive|dr\.?|boulevard|blvd\.?|sector|block|apartment|apt\.?|flat|floor)\b[^\n]*/gi;

const PIN_CODE_PATTERN = /\b(?:pin|postal|zip)\s*(?:code)?\s*[:\-]?\s*\d{5,6}\b/gi;

const BIAS_LINE_PATTERN =
  /\b(?:gender|sex|marital\s+status|nationality|religion|caste|community|date\s+of\s+birth|dob)\b\s*[:\-][^\n]*/gi;

function redactPhoneNumbers(text: string): string {
  return text.replace(/\+?\d[\d\s().-]{7,}\d/g, (candidate) => {
    const digits = candidate.replace(/\D/g, '');
    // Avoid removing ordinary years, percentages, and experience durations.
    if (digits.length < 10 || digits.length > 13) return candidate;
    if (/^(?:19|20)\d{2}$/.test(digits)) return candidate;
    return '[PHONE REDACTED]';
  });
}

function redactAddresses(text: string): string {
  const lines = text.split(/\r?\n/);
  const redacted = lines.map((line) => {
    if (!line.trim()) return line;
    if (ADDRESS_LINE_KEYWORDS.test(line) || PIN_CODE_PATTERN.test(line)) {
      return '[ADDRESS REDACTED]';
    }
    return line;
  });

  return redacted.join('\n').replace(ADDRESS_PATTERN, '[ADDRESS REDACTED]');
}

export function stripPII(text: string): string {
  let sanitized = text;

  sanitized = sanitized.replace(SOCIAL_PROFILE_PATTERN, '[SOCIAL PROFILE REDACTED]');
  sanitized = sanitized.replace(EMAIL_PATTERN, '[EMAIL REDACTED]');
  sanitized = sanitized.replace(SOCIAL_HANDLE_PATTERN, '[SOCIAL HANDLE REDACTED]');

  for (const pattern of AGE_PATTERNS) {
    sanitized = sanitized.replace(pattern, '[AGE REDACTED]');
  }

  for (const pattern of GRADUATION_YEAR_PATTERNS) {
    sanitized = sanitized.replace(pattern, (match) =>
      match.replace(/\b(?:19|20)\d{2}\b/g, '[GRADUATION YEAR REDACTED]'),
    );
  }

  sanitized = sanitized.replace(BIAS_LINE_PATTERN, '[BIAS ATTRIBUTE REDACTED]');
  sanitized = redactAddresses(sanitized);
  sanitized = redactPhoneNumbers(sanitized);

  return sanitized
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
