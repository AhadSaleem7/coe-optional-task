import type { Content, Part } from '@google/genai';
import { env } from '../../config/env.js';
import { EmployeeModel } from '../../models/Employee.js';
import { AppError } from '../../middleware/errorHandler.js';
import { geminiClient, type LlmUsage, usageFromResponse } from '../../services/gemini.js';
import { hrCopilotTools, getToolByName } from '../../tools/index.js';
import type { Citation, ToolContext, ToolTraceEntry } from '../../tools/types.js';
import { classifySensitiveIntent } from './sensitiveIntent.js';
import { buildHrCopilotSystemPrompt } from './prompt.js';

export interface HrCopilotEmployee {
  employeeId: string;
  name: string;
  role: string;
  department: string;
  onProbation: boolean;
  leaveBalance: {
    CL: number;
    EL: number;
  };
}

export interface HrCopilotResult {
  answer: string;
  citations: Citation[];
  toolTrace: ToolTraceEntry[];
  toolsInvoked: string[];
  escalated: boolean;
  employee: HrCopilotEmployee;
  steps: number;
  usage: LlmUsage;
  preRouted: boolean;
}

function toEmployee(employee: {
  employeeId: string;
  name: string;
  role: string;
  department: string;
  onProbation: boolean;
  leaveBalance: { CL: number; EL: number };
}): HrCopilotEmployee {
  return {
    employeeId: employee.employeeId,
    name: employee.name,
    role: employee.role,
    department: employee.department,
    onProbation: employee.onProbation,
    leaveBalance: {
      CL: employee.leaveBalance.CL,
      EL: employee.leaveBalance.EL,
    },
  };
}

export function isApplyToolAvailable(employee: HrCopilotEmployee, message: string): boolean {
  const asksForEarnedLeave = /\b(?:EL|earned\s+leave)\b/i.test(message);
  if (employee.onProbation && asksForEarnedLeave) return false;
  return true;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export async function runHrCopilot(input: {
  employeeId: string;
  message: string;
}): Promise<HrCopilotResult> {
  const employeeDoc = await EmployeeModel.findOne({ employeeId: input.employeeId }).lean();
  if (!employeeDoc) {
    throw new AppError(404, 'EMPLOYEE_NOT_FOUND', `No employee exists with ID ${input.employeeId}.`);
  }

  const employee = toEmployee(employeeDoc);
  const citations: Citation[] = [];
  const toolTrace: ToolTraceEntry[] = [];
  const toolsInvoked: string[] = [];
  const context: ToolContext = { employeeId: employee.employeeId, citations };

  const sensitive = classifySensitiveIntent(input.message);
  if (sensitive.sensitive) {
    const escalation = (await getToolByName('escalateToHrPartner')!.execute(
      {
        employeeId: employee.employeeId,
        topic: sensitive.topic ?? 'Sensitive personnel matter',
        summary: input.message,
      },
      context,
    )) as { escalationId?: string };

    toolsInvoked.push('escalateToHrPartner');
    toolTrace.push({
      step: 1,
      tool: 'escalateToHrPartner',
      args: {
        employeeId: employee.employeeId,
        topic: sensitive.topic ?? 'Sensitive personnel matter',
      },
      result: escalation,
      status: 'success',
    });

    return {
      answer: `I've escalated this ${(
        sensitive.topic ?? 'sensitive personnel matter'
      ).toLowerCase()} to your HR Partner confidentially. Reference: ${
        escalation.escalationId ?? 'created'
      }. A People Ops partner will follow up with you directly.`,
      citations,
      toolTrace,
      toolsInvoked,
      escalated: true,
      employee,
      steps: 1,
      usage: { promptTokens: 0, completionTokens: 0 },
      preRouted: true,
    };
  }

  const applyToolAvailable = isApplyToolAvailable(employee, input.message);
  const availableTools = hrCopilotTools.filter(
    (tool) => tool.name !== 'applyLeaveRequest' || applyToolAvailable,
  );

  const systemInstruction = buildHrCopilotSystemPrompt(
    {
      employeeId: employee.employeeId,
      name: employee.name,
      role: employee.role,
      department: employee.department,
    },
    { applyToolAvailable },
  );

  const contents: Content[] = [
    {
      role: 'user',
      parts: [{ text: input.message }],
    },
  ];

  let usage: LlmUsage = { promptTokens: 0, completionTokens: 0 };
  let finalAnswer = '';
  let steps = 0;

  for (let step = 1; step <= env.MAX_AGENT_STEPS; step += 1) {
    steps = step;

    const response = await geminiClient.models.generateContent({
      model: env.GEMINI_MODEL,
      contents,
      config: {
        systemInstruction,
        temperature: 0.2,
        maxOutputTokens: 2000,
        tools: [{ functionDeclarations: availableTools.map((tool) => tool.declaration) }],
      },
    });

    const stepUsage = usageFromResponse(response);
    usage = {
      promptTokens: usage.promptTokens + stepUsage.promptTokens,
      completionTokens: usage.completionTokens + stepUsage.completionTokens,
    };

    const calls = response.functionCalls ?? [];

    if (!calls.length) {
      finalAnswer = response.text?.trim() ?? '';
      break;
    }

    const modelContent = response.candidates?.[0]?.content;
    if (modelContent) {
      // Preserve the exact model parts (including Gemini thought signatures)
      // when feeding function-call turns back into the conversation.
      contents.push(modelContent);
    } else {
      contents.push({
        role: 'model',
        parts: calls.map((call) => ({ functionCall: call })),
      });
    }

    const responseParts: Part[] = [];

    for (const call of calls) {
      const name = call.name ?? 'unknown';
      const args = call.args ?? {};
      const tool = getToolByName(name);
      let result: unknown;
      let status: 'success' | 'error' = 'success';

      if (!tool) {
        result = { success: false, reason: `UNKNOWN_TOOL: No tool named ${name}.` };
        status = 'error';
      } else {
        try {
          result = await tool.execute(args, context);
        } catch (error) {
          result = {
            success: false,
            reason: `TOOL_ERROR: ${errorMessage(error)}`,
          };
          status = 'error';
        }
      }

      toolsInvoked.push(name);
      toolTrace.push({ step, tool: name, args, result, status });
      responseParts.push({
        functionResponse: {
          name,
          response: { output: result },
        },
      });
    }

    contents.push({ role: 'user', parts: responseParts });
  }

  if (!finalAnswer) {
    finalAnswer =
      'I completed the available checks but reached my 5-step limit before I could finish. Please rephrase the request or contact your HR Partner for help.';
  }

  return {
    answer: finalAnswer,
    citations,
    toolTrace,
    toolsInvoked,
    escalated: false,
    employee,
    steps,
    usage,
    preRouted: false,
  };
}
