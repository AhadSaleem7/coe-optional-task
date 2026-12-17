import { Router } from 'express';
import { HrCopilotRequestSchema } from '../schemas/hrCopilot.js';
import { runHrCopilot } from '../workflows/hrCopilot/agentLoop.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import {
  getElapsedMs,
  getTraceId,
  setTraceTelemetry,
} from '../middleware/requestTrace.js';

export const hrCopilotRouter = Router();

hrCopilotRouter.post(
  '/hr-copilot',
  asyncHandler(async (req, res) => {
    // Set workflow first so validation failures and unexpected errors are still
    // attributed correctly by the request-level trace logger.
    setTraceTelemetry(res, { workflow: 'hr-copilot' });

    const traceId = getTraceId(res);
    const input = HrCopilotRequestSchema.parse(req.body);
    const result = await runHrCopilot(input);

    setTraceTelemetry(res, {
      promptTokens: result.usage.promptTokens,
      completionTokens: result.usage.completionTokens,
      toolsInvoked: result.toolsInvoked,
    });

    res.status(200).json({
      success: true,
      data: {
        answer: result.answer,
        citations: result.citations,
        toolTrace: result.toolTrace,
        escalated: result.escalated,
        employee: result.employee,
        meta: {
          traceId,
          latencyMs: getElapsedMs(res),
          promptTokens: result.usage.promptTokens,
          completionTokens: result.usage.completionTokens,
          toolsInvoked: result.toolsInvoked,
          steps: result.steps,
          preRouted: result.preRouted,
        },
      },
    });
  }),
);
