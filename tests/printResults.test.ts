import { describe, expect, it } from "vitest";

import { formatReviewResults } from "../src/printResults";
import type { ReviewResult } from "../src/reviewSchema";

describe("formatReviewResults", () => {
  it("formats a valid empty review result", () => {
    const result: ReviewResult = {
      issues: [],
      summary: "No issues were found in the reviewed project.",
      overallScore: 98,
    };

    expect(formatReviewResults(result)).toBe(`==================================================
REVIEW RESULTS
==================================================

Score: 98/100
Issues Found: 0

Summary: No issues were found in the reviewed project.
`);
  });

  it("renders token usage when provided", () => {
    const result: ReviewResult = {
      issues: [],
      summary: "Usage summary is available.",
      overallScore: 91,
    };

    const output = formatReviewResults(result, {
      turns: 11,
      inputTokens: 45243,
      outputTokens: 2109,
      cacheWriteTokens: 21229,
      cacheReadTokens: 121728,
      totalTokens: 190309,
      costUsd: 0.472485,
    });

    expect(output).toContain("Token Usage:");
    expect(output).toContain("  Turns: 11");
    expect(output).toContain("  Input: 45243");
    expect(output).toContain("  Output: 2109");
    expect(output).toContain("  Cache Write: 21229");
    expect(output).toContain("  Cache Read: 121728");
    expect(output).toContain("  Total: 190309");
    expect(output).toContain("  Cost (USD): 0.472485");
  });

  it("groups issues by severity in descending order", () => {
    const result: ReviewResult = {
      issues: [
        {
          severity: "low",
          category: "style",
          file: "src/helpers.ts",
          description: "The helper name is vague.",
          suggestion: "Rename it to reflect the returned value.",
        },
        {
          severity: "critical",
          category: "security",
          file: "src/db.ts",
          line: 18,
          description: "User input is interpolated into a SQL query.",
          suggestion: "Use a parameterized statement.",
        },
        {
          severity: "high",
          category: "bug",
          file: "src/users.ts",
          line: 9,
          description: "The loop iterates one item past the array bounds.",
        },
        {
          severity: "medium",
          category: "performance",
          file: "src/cache.ts",
          line: 27,
          description: "A cache miss triggers repeated synchronous disk reads.",
        },
      ],
      summary: "The review found four issues across security, bug, performance, and style.",
      overallScore: 61,
    };

    const output = formatReviewResults(result);

    expect(output).toContain("CRITICAL (1)\n------------------------------\n\n[security] src/db.ts:18");
    expect(output).toContain("HIGH (1)\n------------------------------\n\n[bug] src/users.ts:9");
    expect(output).toContain("MEDIUM (1)\n------------------------------\n\n[performance] src/cache.ts:27");
    expect(output).toContain("LOW (1)\n------------------------------\n\n[style] src/helpers.ts");

    const criticalIndex = output.indexOf("CRITICAL (1)");
    const highIndex = output.indexOf("HIGH (1)");
    const mediumIndex = output.indexOf("MEDIUM (1)");
    const lowIndex = output.indexOf("LOW (1)");

    expect(criticalIndex).toBeLessThan(highIndex);
    expect(highIndex).toBeLessThan(mediumIndex);
    expect(mediumIndex).toBeLessThan(lowIndex);
  });

  it("omits optional line and suggestion fields when they are missing", () => {
    const result: ReviewResult = {
      issues: [
        {
          severity: "medium",
          category: "style",
          file: "src/output.ts",
          description: "This formatter branch could use a clearer name.",
        },
      ],
      summary: "One maintainability issue was found.",
      overallScore: 84,
    };

    const output = formatReviewResults(result);

    expect(output).toContain("[style] src/output.ts");
    expect(output).not.toContain("[style] src/output.ts:");
    expect(output).not.toContain("Suggestion:");
  });
});
