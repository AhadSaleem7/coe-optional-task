import type { FunctionDeclaration } from '@google/genai';

export interface Citation {
  docId: string;
  title: string;
  excerpt: string;
  score: number;
}

export interface ToolContext {
  employeeId: string;
  citations: Citation[];
}

export interface ToolTraceEntry {
  step: number;
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
  status: 'success' | 'error';
}

export interface ToolDefinition {
  name: string;
  declaration: FunctionDeclaration;
  execute: (args: Record<string, unknown>, context: ToolContext) => Promise<unknown>;
}
