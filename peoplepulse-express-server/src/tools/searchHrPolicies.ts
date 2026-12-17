import { Type } from '@google/genai';
import { SearchHrPoliciesArgsSchema } from '../schemas/hrCopilot.js';
import { searchHrPolicies } from '../services/rag.js';
import type { ToolDefinition } from './types.js';

export const searchHrPoliciesTool: ToolDefinition = {
  name: 'searchHrPolicies',
  declaration: {
    name: 'searchHrPolicies',
    description:
      'Search the company policy knowledge base using semantic similarity. Use this before answering any question about leave, hybrid work, attendance, travel, or reimbursement. Returns the top 2 policy excerpts with document IDs that must be cited in the answer.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'A focused policy question or set of keywords, for example "casual leave cap".',
        },
      },
      required: ['query'],
    },
  },
  async execute(args, context) {
    const { query } = SearchHrPoliciesArgsSchema.parse(args);
    const results = await searchHrPolicies(query, 2);

    for (const result of results) {
      const exists = context.citations.some(
        (citation) =>
          citation.docId === result.docId && citation.excerpt === result.excerpt,
      );
      if (!exists) context.citations.push(result);
    }

    return {
      success: true,
      query,
      results: results.map((result) => ({
        docId: result.docId,
        title: result.title,
        excerpt: result.excerpt,
        relevance: result.score,
      })),
    };
  },
};
