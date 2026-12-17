export interface WorkflowMeta {
  traceId: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  toolsInvoked: string[];
  modelAttempts?: number;
  piiSanitized?: boolean;
  steps?: number;
  preRouted?: boolean;
}

export type ScreeningDecision = 'SHORTLIST' | 'HOLD' | 'REJECT';

export interface ScreeningEvaluation {
  reasoningStepByStep: string;
  matchScore: number;
  matchedSkills: string[];
  missingMustHaves: string[];
  interviewQuestions: string[];
  decision: ScreeningDecision;
}

export interface ScreeningInvite {
  inviteId: string;
  status: string;
  candidateEmail: string;
  roleTitle: string;
  suggestedQuestions: string[];
}

export interface ScreeningData {
  evaluation: ScreeningEvaluation;
  invite: ScreeningInvite | null;
  meta: WorkflowMeta;
}

export interface Citation {
  docId: string;
  title: string;
  excerpt: string;
  score: number;
}

export interface ToolTraceEntry {
  step: number;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  status: 'success' | 'error';
}

export interface EmployeeInfo {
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

export interface HrCopilotData {
  answer: string;
  citations: Citation[];
  toolTrace: ToolTraceEntry[];
  escalated: boolean;
  employee: EmployeeInfo;
  meta: WorkflowMeta;
}

export class ApiError extends Error {
  readonly details?: unknown;

  constructor(message: string, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.details = details;
  }
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? '';

async function request<T>(path: string, payload: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new ApiError(
      'Could not reach the PeoplePulse server. Confirm the Express server is running on port 5000.',
    );
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch {
    throw new ApiError(`The server returned an unreadable response (HTTP ${response.status}).`);
  }

  const envelope = json as {
    success?: boolean;
    data?: T;
    error?: { message?: string; details?: unknown };
  };

  if (!response.ok || !envelope.success || !envelope.data) {
    throw new ApiError(
      envelope.error?.message ?? `Request failed with HTTP ${response.status}.`,
      envelope.error?.details,
    );
  }

  return envelope.data;
}

export function screenCandidate(payload: {
  jobDescription: string;
  resumeText: string;
  candidateEmail: string;
}): Promise<ScreeningData> {
  return request<ScreeningData>('/api/screen-candidate', payload);
}

export function askHrCopilot(payload: {
  employeeId: string;
  message: string;
}): Promise<HrCopilotData> {
  return request<HrCopilotData>('/api/hr-copilot', payload);
}
