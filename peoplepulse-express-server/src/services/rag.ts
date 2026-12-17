import { PolicyChunkModel } from '../models/PolicyChunk.js';
import { env } from '../config/env.js';
import { embedBatch, embedText } from './embeddings.js';
import { cosineSimilarity, lexicalScore } from './ragScoring.js';
import { logServer, logServerError } from '../utils/logger.js';

export interface PolicyChunkRecord {
  docId: string;
  title: string;
  chunkIndex: number;
  content: string;
  embedding: number[];
  embeddingModel: string;
}

export interface PolicySearchResult {
  docId: string;
  title: string;
  excerpt: string;
  score: number;
}

type RetrievalMode = 'semantic' | 'lexical';

let chunks: PolicyChunkRecord[] = [];
let retrievalMode: RetrievalMode = 'lexical';
let initializationPromise: Promise<void> | null = null;

async function loadRag(): Promise<void> {
  chunks = (await PolicyChunkModel.find().lean()).map((chunk) => ({
    docId: chunk.docId,
    title: chunk.title,
    chunkIndex: chunk.chunkIndex,
    content: chunk.content,
    embedding: chunk.embedding ?? [],
    embeddingModel: chunk.embeddingModel ?? '',
  }));

  if (!chunks.length) {
    throw new Error('No policy chunks found. Seed the database before starting the server.');
  }

  const needsEmbedding = chunks.filter(
    (chunk) => chunk.embedding.length === 0 || chunk.embeddingModel !== env.EMBEDDING_MODEL,
  );

  if (needsEmbedding.length) {
    try {
      const vectors = await embedBatch(needsEmbedding.map((chunk) => chunk.content));
      await PolicyChunkModel.bulkWrite(
        needsEmbedding.map((chunk, index) => ({
          updateOne: {
            filter: { docId: chunk.docId, chunkIndex: chunk.chunkIndex },
            update: {
              $set: {
                embedding: vectors[index],
                embeddingModel: env.EMBEDDING_MODEL,
              },
            },
          },
        })),
      );

      chunks = chunks.map((chunk) => {
        const vectorIndex = needsEmbedding.findIndex(
          (item) => item.docId === chunk.docId && item.chunkIndex === chunk.chunkIndex,
        );
        if (vectorIndex === -1) return chunk;
        return {
          ...chunk,
          embedding: vectors[vectorIndex],
          embeddingModel: env.EMBEDDING_MODEL,
        };
      });

      retrievalMode = 'semantic';
      logServer('RAG initialized with semantic embeddings.', {
        model: env.EMBEDDING_MODEL,
        chunks: chunks.length,
      });
    } catch (error) {
      retrievalMode = 'lexical';
      logServerError(
        'Embedding model unavailable; falling back to deterministic lexical retrieval.',
        error,
      );
    }
  } else {
    retrievalMode = 'semantic';
    logServer('RAG initialized from stored embeddings.', {
      model: env.EMBEDDING_MODEL,
      chunks: chunks.length,
    });
  }
}

export async function initializeRag(): Promise<void> {
  await loadRag();
}

export async function ensureRagInitialized(): Promise<void> {
  if (chunks.length) return;
  if (!initializationPromise) {
    initializationPromise = loadRag().finally(() => {
      initializationPromise = null;
    });
  }
  await initializationPromise;
}

export function getRagStatus(): { mode: RetrievalMode; chunks: number } {
  return { mode: retrievalMode, chunks: chunks.length };
}

export async function searchHrPolicies(query: string, topK = 2): Promise<PolicySearchResult[]> {
  if (!chunks.length) {
    await ensureRagInitialized();
  }
  if (!chunks.length) return [];

  let queryVector: number[] | null = null;
  if (retrievalMode === 'semantic') {
    try {
      queryVector = await embedText(query);
    } catch (error) {
      logServerError('Query embedding failed; using lexical retrieval for this request.', error);
    }
  }

  const scored = chunks.map((chunk) => ({
    chunk,
    score: queryVector
      ? cosineSimilarity(queryVector, chunk.embedding)
      : lexicalScore(query, chunk.content),
  }));

  scored.sort((a, b) => b.score - a.score);

  return scored.slice(0, topK).map(({ chunk, score }) => ({
    docId: chunk.docId,
    title: chunk.title,
    excerpt: chunk.content,
    score: Number(score.toFixed(4)),
  }));
}
