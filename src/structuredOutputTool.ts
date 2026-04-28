import { Type } from "@mariozechner/pi-ai";
import type { ToolDefinition } from "@mariozechner/pi-coding-agent";

const structuredOutputSchema = Type.Object({
  issues: Type.Array(
    Type.Object({
      severity: Type.String({
        description: 'Issue severity: "low", "medium", "high", or "critical".',
      }),
      category: Type.String({
        description: 'Issue category: "bug", "security", "performance", or "style".',
      }),
      file: Type.String({ description: "Path to the affected file." }),
      line: Type.Optional(Type.Number({ description: "1-based line number when known." })),
      description: Type.String({ description: "Clear explanation of the issue." }),
      suggestion: Type.Optional(Type.String({ description: "Optional suggested fix." })),
    }),
  ),
  summary: Type.String({ description: "Short high-level summary of the review." }),
  overallScore: Type.Number({ description: "Overall code quality score from 0 to 100." }),
});

export function createStructuredOutputTool(): ToolDefinition<typeof structuredOutputSchema> {
  return {
    name: "structured_output",
    label: "Structured Output",
    description:
      "Return the final review result as structured data. Use this as the last action after you finish analyzing the codebase.",
    promptSnippet: "Emit the final review result with the structured_output tool",
    promptGuidelines: [
      "Use structured_output as your final action once the review is complete.",
      "Do not emit a free-form final answer when the user expects machine-readable review output.",
      "Populate issues, summary, and overallScore carefully before calling structured_output.",
      "After calling structured_output, do not emit another assistant response in the same turn.",
    ],
    parameters: structuredOutputSchema,
    async execute(_toolCallId, params) {
      return {
        content: [{ type: "text", text: "Structured review result captured." }],
        details: params,
        terminate: true,
      };
    },
  };
}
