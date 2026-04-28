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
When you are done, call the structured_output tool with the final review result.
Do not end with a plain-text summary when the structured_output tool is available.`;

export type ReviewEventHandler = (message: string) => void;

export async function runReview(
  runAgentReview: (prompt: string, onEvent: ReviewEventHandler) => Promise<unknown>,
  onEvent: ReviewEventHandler,
): Promise<ReviewResult> {
  const payload = await runAgentReview(REVIEW_PROMPT, onEvent);
  return parseReviewPayload(payload);
}
