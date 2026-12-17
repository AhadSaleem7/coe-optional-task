import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { logTrace, type WorkflowName } from '../utils/logger.js';

export interface TraceTelemetry {
  workflow: WorkflowName;
  promptTokens: number;
  completionTokens: number;
  toolsInvoked: string[];
  errorCode: string;
}

function startedAtOf(res: Response): bigint | undefined {
  return res.locals.traceStartedAt as bigint | undefined;
}

/**
 * Attaches a trace id to every request and emits exactly one single-line JSON
 * trace log when the response finishes. Because the log is written from the
 * `finish` event, it covers healthy responses as well as validation failures,
 * 404s, CORS rejections, and unhandled errors without per-route try/catch
 * logging.
 */
export function requestTrace(req: Request, res: Response, next: NextFunction): void {
  const traceId = randomUUID();
  res.locals.traceId = traceId;
  res.locals.traceStartedAt = process.hrtime.bigint();
  res.locals.traceTelemetry = {};
  res.setHeader('x-trace-id', traceId);

  res.on('finish', () => {
    const telemetry = (res.locals.traceTelemetry ?? {}) as Partial<TraceTelemetry>;
    const status: 'success' | 'error' = res.statusCode >= 400 ? 'error' : 'success';

    logTrace({
      traceId,
      workflow: telemetry.workflow ?? defaultWorkflow(req),
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      latencyMs: getElapsedMs(res),
      promptTokens: telemetry.promptTokens ?? 0,
      completionTokens: telemetry.completionTokens ?? 0,
      toolsInvoked: telemetry.toolsInvoked ?? [],
      status,
      ...(telemetry.errorCode ? { errorCode: telemetry.errorCode } : {}),
    });
  });

  next();
}

function defaultWorkflow(req: Request): WorkflowName {
  if (req.path === '/api/health') return 'health';
  return 'http';
}

export function setTraceTelemetry(res: Response, telemetry: Partial<TraceTelemetry>): void {
  const current = (res.locals.traceTelemetry ?? {}) as Partial<TraceTelemetry>;
  res.locals.traceTelemetry = { ...current, ...telemetry };
}

export function getTraceId(res: Response): string {
  return typeof res.locals.traceId === 'string' ? res.locals.traceId : randomUUID();
}

export function getElapsedMs(res: Response): number {
  const startedAt = startedAtOf(res);
  if (startedAt === undefined) return 0;
  return Math.round(Number(process.hrtime.bigint() - startedAt) / 1_000_000);
}
