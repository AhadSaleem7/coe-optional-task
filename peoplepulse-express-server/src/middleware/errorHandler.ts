import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError } from 'zod';
import { setTraceTelemetry } from './requestTrace.js';
import { logServerError } from '../utils/logger.js';

export class AppError extends Error {
  readonly statusCode: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(statusCode: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export function asyncHandler<T extends RequestHandler>(handler: T): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (error instanceof ZodError) {
    setTraceTelemetry(res, { errorCode: 'VALIDATION_ERROR' });
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Request validation failed.',
        details: error.issues,
      },
    });
    return;
  }

  if (error instanceof AppError) {
    setTraceTelemetry(res, { errorCode: error.code });
    res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.code,
        message: error.message,
        details: error.details,
      },
    });
    return;
  }

  // body-parser failures (malformed JSON, oversized payload) arrive as plain
  // errors with a 4xx status. Surface them as clean client errors.
  const bodyError = error as { status?: unknown } | null;
  if (
    bodyError !== null &&
    typeof bodyError === 'object' &&
    typeof bodyError.status === 'number' &&
    bodyError.status >= 400 &&
    bodyError.status < 500
  ) {
    const isTooLarge = bodyError.status === 413;
    const code = isTooLarge ? 'PAYLOAD_TOO_LARGE' : 'INVALID_JSON';
    setTraceTelemetry(res, { errorCode: code });
    res.status(bodyError.status).json({
      success: false,
      error: {
        code,
        message: isTooLarge ? 'Request body is too large.' : 'Request body is not valid JSON.',
      },
    });
    return;
  }

  const message = error instanceof Error ? error.message : 'Unexpected server error.';
  setTraceTelemetry(res, { errorCode: 'INTERNAL_SERVER_ERROR' });
  logServerError('Unhandled request error.', error);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: process.env.NODE_ENV === 'production' ? 'Unexpected server error.' : message,
    },
  });
}

export function notFoundHandler(req: Request, res: Response): void {
  setTraceTelemetry(res, { workflow: 'not-found', errorCode: 'NOT_FOUND' });
  res.status(404).json({
    success: false,
    error: {
      code: 'NOT_FOUND',
      message: `Route ${req.method} ${req.originalUrl} was not found.`,
    },
  });
}
