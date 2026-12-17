import { describe, expect, it } from 'vitest';
import { POLICY_DOCS } from '../src/data/mockHrData.js';
import { chunkPolicyDocs, cosineSimilarity, lexicalScore } from '../src/services/ragScoring.js';

describe('chunkPolicyDocs', () => {
  const chunks = chunkPolicyDocs(POLICY_DOCS);

  it('produces at least one chunk per policy document', () => {
    for (const doc of POLICY_DOCS) {
      expect(chunks.some((chunk) => chunk.docId === doc.id)).toBe(true);
    }
  });

  it('keeps chunk indexes contiguous within each document', () => {
    for (const doc of POLICY_DOCS) {
      const indexes = chunks
        .filter((chunk) => chunk.docId === doc.id)
        .map((chunk) => chunk.chunkIndex);
      expect(indexes).toEqual(indexes.map((_, index) => index));
    }
  });

  it('preserves policy text in the chunks', () => {
    const leaveText = chunks
      .filter((chunk) => chunk.docId === 'DOC-LEAVE')
      .map((chunk) => chunk.content)
      .join(' ');
    expect(leaveText).toContain('2 consecutive days');
    expect(leaveText).toContain('probation');
  });
});

describe('cosineSimilarity', () => {
  it('scores identical vectors at 1 and orthogonal vectors at 0', () => {
    expect(cosineSimilarity([1, 2, 3], [1, 2, 3])).toBeCloseTo(1);
    expect(cosineSimilarity([1, 0], [0, 1])).toBeCloseTo(0);
  });

  it('returns 0 for mismatched or empty vectors', () => {
    expect(cosineSimilarity([1, 2], [1])).toBe(0);
    expect(cosineSimilarity([], [])).toBe(0);
  });
});

describe('lexicalScore', () => {
  it('ranks a policy chunk higher when query terms appear', () => {
    const hybrid =
      'Gurgaon office employees follow a 3-day in-office hybrid schedule. Remote work exceeding 5 consecutive days requires approval.';
    const travel =
      'Outstation candidates invited for offline interviews are reimbursed up to 8000 for travel.';

    const hybridScore = lexicalScore('hybrid work gurgaon', hybrid);
    const travelScore = lexicalScore('hybrid work gurgaon', travel);

    expect(hybridScore).toBeGreaterThan(travelScore);
  });

  it('ignores stop words and returns 0 for no matches', () => {
    expect(lexicalScore('what is the policy', 'completely unrelated text')).toBe(0);
  });
});
