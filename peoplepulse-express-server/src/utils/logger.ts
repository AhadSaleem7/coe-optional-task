export type WorkflowName =
  | 'screen-candidate'
  | 'hr-copilot'
  | 'health'
  | 'not-found'
  | 'http';

export interface TraceLogPayload {
  traceId: string;
  workflow: WorkflowName;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  toolsInvoked: string[];
  status: 'success' | 'error';
  errorCode?: string;
}

export function logTrace(payload: TraceLogPayload): void {
  const line = JSON.stringify({
    level: payload.status === 'error' ? 'error' : 'info',
    timestamp: new Date().toISOString(),
    ...payload,
  });
  // Single-line JSON logs are intentionally written directly to stdout so they
  // can be shipped to any log aggregator without a parsing step.
  console.log(line);
}

export function logServer(message: string, details?: Record<string, unknown>): void {
  console.log(
    JSON.stringify({
      level: 'info',
      timestamp: new Date().toISOString(),
      message,
      ...details,
    }),
  );
}

export function logServerError(message: string, error: unknown): void {
  const err = error instanceof Error ? error : new Error(String(error));
  console.error(
    JSON.stringify({
      level: 'error',
      timestamp: new Date().toISOString(),
      message,
      error: err.message,
      stack: process.env.NODE_ENV === 'development' ? err.stack : undefined,
    }),
  );
}
