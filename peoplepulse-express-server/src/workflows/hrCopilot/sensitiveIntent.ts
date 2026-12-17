export interface SensitiveIntentResult {
  sensitive: boolean;
  topic?: string;
}

const SENSITIVE_CATEGORIES: Array<{
  topic: string;
  patterns: RegExp[];
}> = [
  {
    topic: 'Compensation discrepancy',
    patterns: [
      /(?:salary|compensation|pay|ctc|offer\s+letter).{0,60}(?:discrepan|mismatch|wrong|incorrect|error|short|less|not\s+match|issue)/i,
      /(?:discrepan|mismatch|wrong|incorrect|error|short|less).{0,60}(?:salary|compensation|pay|ctc|offer\s+letter)/i,
    ],
  },
  {
    topic: 'Harassment or discrimination allegation',
    patterns: [/harass/i, /discriminat/i, /inappropriate\s+(?:behavio|conduct|remark|message)/i],
  },
  {
    topic: 'Disciplinary matter',
    patterns: [
      /disciplinary/i,
      /termination/i,
      /warning\s+letter/i,
      /performance\s+improvement\s+plan/i,
      /\bpip\b/i,
      /complaint\s+against/i,
    ],
  },
  {
    topic: 'Manual policy exception request',
    patterns: [
      /policy\s+exception/i,
      /\bwaive\b/i,
      /\boverride\b/i,
      /special\s+approval/i,
      /outside\s+(?:the\s+)?policy/i,
      /out\s+of\s+policy/i,
    ],
  },
];

export function classifySensitiveIntent(message: string): SensitiveIntentResult {
  for (const category of SENSITIVE_CATEGORIES) {
    if (category.patterns.some((pattern) => pattern.test(message))) {
      return { sensitive: true, topic: category.topic };
    }
  }

  return { sensitive: false };
}
