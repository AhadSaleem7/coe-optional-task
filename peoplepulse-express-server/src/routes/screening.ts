import { Router } from 'express';
import { ScreenCandidateRequestSchema } from '../schemas/screening.js';
import { screenCandidate } from '../workflows/screening/screeningService.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  getElapsedMs,
  getTraceId,
  setTraceTelemetry,
} from '../middleware/requestTrace.js';

export const screeningRouter = Router();

screeningRouter.post(
  '/screen-candidate',
  asyncHandler(async (req, res) => {
    // Set workflow first so validation failures and unexpected errors are still
    // attributed correctly by the request-level trace logger.
    setTraceTelemetry(res, { workflow: 'screen-candidate' });

    const traceId = getTraceId(res);
    const input = ScreenCandidateRequestSchema.parse(req.body);
    const result = await screenCandidate(input);
    const toolsInvoked = result.invite ? ['draftInterviewInvite'] : [];

    setTraceTelemetry(res, {
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      toolsInvoked,
    });

    res.status(200).json({
      success: true,
      data: {
        evaluation: result.evaluation,
        invite: result.invite,
        meta: {
          traceId,
          latencyMs: getElapsedMs(res),
          promptTokens: result.usage.promptTokens,
          completionTokens: result.usage.completionTokens,
          toolsInvoked,
          modelAttempts: result.modelAttempts,
          piiSanitized: true,
        },
      },
    });
  }),
);
