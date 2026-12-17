import { GoogleGenAI, type GenerateContentResponse, type Schema } from '@google/genai';
import type { z } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

export const geminiClient = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

export interface LlmUsage {
  promptTokens: number;
  completionTokens: number;
}

export function usageFromResponse(response: GenerateContentResponse): LlmUsage {
  return {
    promptTokens: response.usageMetadata?.promptTokenCount ?? 0,
    completionTokens:
      (response.usageMetadata?.candidatesTokenCount ?? 0) +
      (response.usageMetadata?.thoughtsTokenCount ?? 0),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function statusOf(error: unknown): number | undefined {
  if (typeof error === 'object' && error !== null && 'status' in error) {
    const status = (error as { status?: unknown }).status;
    if (typeof status === 'number') return status;
  }
  return undefined;
}

async function withApiRetry<T>(operation: () => Promise<T>, attempts = 3): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      const status = statusOf(error);
      const retryable = status === 429 || status === 500 || status === 502 || status === 503;
      if (!retryable || attempt === attempts) break;
      await sleep(500 * 2 ** (attempt - 1));
    }
  }

  const status = statusOf(lastError);
  const message = lastError instanceof Error ? lastError.message : 'Gemini request failed.';
  throw new AppError(
    status === 429 ? 429 : 502,
    status === 429 ? 'LLM_RATE_LIMITED' : 'LLM_REQUEST_FAILED',
    status === 429
      ? 'The AI service is rate limited. Please retry shortly.'
      : `The AI service could not complete the request: ${message}`,
  );
}

export interface StructuredGenerationOptions<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  responseSchema: Schema;
  temperature?: number;
  maxOutputTokens?: number;
}

export interface StructuredGenerationResult<T> {
  data: T;
  usage: LlmUsage;
  raw: string;
  attempts: number;
}

export async function generateStructured<T>(
  options: StructuredGenerationOptions<T>,
): Promise<StructuredGenerationResult<T>> {
  let userPrompt = options.user;
  let lastValidationError = '';

  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const response = await withApiRetry(() =>
      geminiClient.models.generateContent({
        model: env.GEMINI_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction: options.system,
          temperature: options.temperature ?? 0.2,
          maxOutputTokens: options.maxOutputTokens ?? 2500,
          responseMimeType: 'application/json',
          responseSchema: options.responseSchema,
        },
      }),
    );

    const raw = response.text ?? '';
    const usage = usageFromResponse(response);

    try {
      const parsed = JSON.parse(raw) as unknown;
      const data = options.schema.parse(parsed);
      return { data, usage, raw, attempts: attempt };
    } catch (error) {
      lastValidationError = error instanceof Error ? error.message : String(error);
      userPrompt = `${options.user}\n\nYour previous response was rejected because it did not match the required JSON contract:\n${lastValidationError}\nReturn a corrected JSON object only.`;
    }
  }

  throw new AppError(
    502,
    'LLM_INVALID_OUTPUT',
    'The AI service returned output that did not match the required schema.',
    { validationError: lastValidationError },
  );
}

export async function generateText(params: {
  system: string;
  user: string;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ text: string; usage: LlmUsage }> {
  const response = await withApiRetry(() =>
    geminiClient.models.generateContent({
      model: env.GEMINI_MODEL,
      contents: params.user,
      config: {
        systemInstruction: params.system,
        temperature: params.temperature ?? 0.3,
        maxOutputTokens: params.maxOutputTokens ?? 800,
      },
    }),
  );

  return {
    text: response.text?.trim() ?? '',
    usage: usageFromResponse(response),
  };
}
