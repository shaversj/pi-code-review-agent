import { reviewResultSchema, type ReviewResult } from "./reviewSchema";

export function parseReviewPayload(payload: unknown): ReviewResult {
  if (typeof payload === "string") {
    try {
      return reviewResultSchema.parse(JSON.parse(payload));
    } catch {
      throw new Error("Unable to parse review result payload");
    }
  }

  return reviewResultSchema.parse(payload);
}

export const REVIEW_PROMPT = `Review all source code under the current project root, including files in nested directories, for:
1. Bugs and potential crashes
2. Security vulnerabilities
3. Performance issues
4. Code quality improvements

Search recursively through the project unless a file or directory is excluded by project settings.
Be specific about file names and line numbers.
Do not read or analyze files under .env files, .idea, secrets, .venv, dist, or node_modules.

Return only valid JSON with this exact structure:
{
  "issues": [
    {
      "severity": "low" | "medium" | "high" | "critical",
      "category": "bug" | "security" | "performance" | "style",
      "file": "path/to/file",
      "line": 123,
      "description": "What is wrong",
      "suggestion": "How to fix it"
    }
  ],
  "summary": "Short summary",
  "overallScore": 0
}`;

export type ReviewEventHandler = (message: string) => void;

export async function runReview(
  runAgentReview: (prompt: string, onEvent: ReviewEventHandler) => Promise<unknown>,
  onEvent: ReviewEventHandler,
): Promise<ReviewResult> {
  const payload = await runAgentReview(REVIEW_PROMPT, onEvent);
  return parseReviewPayload(payload);
}
