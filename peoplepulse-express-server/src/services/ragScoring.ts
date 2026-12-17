import type { PolicyDocSeed } from '../data/mockHrData.js';

export interface PolicyChunkInput {
  docId: string;
  title: string;
  chunkIndex: number;
  content: string;
}

export function chunkPolicyDocs(docs: PolicyDocSeed[]): PolicyChunkInput[] {
  const chunks: PolicyChunkInput[] = [];

  for (const doc of docs) {
    const sentences = doc.content
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);

    let index = 0;
    let buffer = '';

    for (const sentence of sentences) {
      const candidate = buffer ? `${buffer} ${sentence}` : sentence;
      // Keep short fragments with their neighbour so every chunk carries a
      // complete policy idea rather than a dangling clause.
      if (candidate.length < 40 && sentence !== sentences[sentences.length - 1]) {
        buffer = candidate;
        continue;
      }

      chunks.push({
        docId: doc.id,
        title: doc.title,
        chunkIndex: index,
        content: candidate,
      });
      index += 1;
      buffer = '';
    }

    if (buffer) {
      chunks.push({
        docId: doc.id,
        title: doc.title,
        chunkIndex: index,
        content: buffer,
      });
    }
  }

  return chunks;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  if (a.length !== b.length || a.length === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }

  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

const STOP_WORDS = new Set([
  'a',
  'an',
  'and',
  'are',
  'as',
  'at',
  'be',
  'by',
  'can',
  'do',
  'for',
  'from',
  'how',
  'i',
  'in',
  'is',
  'it',
  'my',
  'of',
  'on',
  'or',
  'the',
  'to',
  'what',
  'when',
  'where',
  'which',
  'who',
  'with',
]);

export function lexicalScore(query: string, content: string): number {
  const queryTerms = new Set(
    query
      .toLowerCase()
      .split(/\W+/)
      .filter((term) => term.length > 1 && !STOP_WORDS.has(term)),
  );
  if (!queryTerms.size) return 0;

  const contentTerms = new Set(
    content
      .toLowerCase()
      .split(/\W+/)
      .filter((term) => term.length > 1 && !STOP_WORDS.has(term)),
  );

  let matches = 0;
  for (const term of queryTerms) {
    if (contentTerms.has(term)) matches += 1;
  }
  return matches / queryTerms.size;
}
