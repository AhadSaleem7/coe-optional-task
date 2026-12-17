import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import {
  pipeline,
  type FeatureExtractionPipeline,
} from '@huggingface/transformers';
import { env } from '../config/env.js';

let extractorPromise: Promise<FeatureExtractionPipeline> | null = null;

async function getExtractor(): Promise<FeatureExtractionPipeline> {
  if (!extractorPromise) {
    const cacheDir = path.resolve(process.cwd(), env.EMBEDDING_CACHE_DIR);
    await mkdir(cacheDir, { recursive: true });

    extractorPromise = (
      pipeline('feature-extraction', env.EMBEDDING_MODEL, {
        cache_dir: cacheDir,
      }) as Promise<FeatureExtractionPipeline>
    ).catch((error: unknown) => {
      // Allow later requests to retry if the model download/load failed transiently.
      extractorPromise = null;
      throw error;
    });
  }

  return extractorPromise;
}

function toVector(output: unknown): number[] {
  const tensor = output as { tolist?: () => unknown };
  const list = tensor.tolist?.();
  if (!Array.isArray(list)) {
    throw new Error('Embedding model returned an unexpected output shape.');
  }

  // A single input normally returns [[...]]. A batched input returns [[...], ...].
  const vector = Array.isArray(list[0]) ? (list[0] as number[]) : (list as number[]);
  if (!vector.length || typeof vector[0] !== 'number') {
    throw new Error('Embedding model returned an empty vector.');
  }
  return vector;
}

export async function embedText(text: string): Promise<number[]> {
  const extractor = await getExtractor();
  const output = await extractor(text, { pooling: 'mean', normalize: true });
  return toVector(output);
}

export async function embedBatch(texts: string[]): Promise<number[][]> {
  if (!texts.length) return [];
  const extractor = await getExtractor();
  const output = await extractor(texts, { pooling: 'mean', normalize: true });
  const tensor = output as { tolist?: () => unknown };
  const list = tensor.tolist?.();
  if (!Array.isArray(list)) {
    throw new Error('Embedding model returned an unexpected batch output shape.');
  }
  return (list as number[][]).map((vector) => {
    if (!Array.isArray(vector) || !vector.length) {
      throw new Error('Embedding model returned an empty vector in a batch.');
    }
    return vector;
  });
}

export async function warmUpEmbeddings(): Promise<void> {
  await embedText('peoplepulse warmup');
}
