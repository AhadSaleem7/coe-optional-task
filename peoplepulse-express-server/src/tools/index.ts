import { applyLeaveRequestTool } from './applyLeaveRequest.js';
import { escalateToHrPartnerTool } from './escalateToHrPartner.js';
import { getEmployeeLeaveBalanceTool } from './getEmployeeLeaveBalance.js';
import { searchHrPoliciesTool } from './searchHrPolicies.js';
import type { ToolDefinition } from './types.js';

export const hrCopilotTools: ToolDefinition[] = [
  searchHrPoliciesTool,
  getEmployeeLeaveBalanceTool,
  applyLeaveRequestTool,
  escalateToHrPartnerTool,
];

export function getToolByName(name: string): ToolDefinition | undefined {
  return hrCopilotTools.find((tool) => tool.name === name);
}
