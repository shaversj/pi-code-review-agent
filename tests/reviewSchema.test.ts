import { describe, expect, it } from "vitest";

import {
  reviewCategorySchema,
  reviewIssueSchema,
  reviewResultSchema,
  reviewSeveritySchema,
} from "../src/reviewSchema";

describe("review schema", () => {
  it("accepts a valid review result payload", () => {
    const result = reviewResultSchema.parse({
      issues: [
        {
          severity: "high",
          category: "security",
          file: "src/db.ts",
          line: 42,
          description: "Unsanitized user input is interpolated into SQL.",
          suggestion: "Use parameterized queries instead of string interpolation.",
        },
      ],
      summary: "The review found one high-severity SQL injection risk.",
      overallScore: 72,
    });

    expect(result.issues).toHaveLength(1);
    expect(result.issues[0]?.line).toBe(42);
    expect(result.overallScore).toBe(72);
  });

  it("allows optional line and suggestion fields to be omitted", () => {
    const issue = reviewIssueSchema.parse({
      severity: "low",
      category: "style",
      file: "src/helpers.ts",
      description: "This helper could use a more descriptive name.",
    });

    expect(issue.line).toBeUndefined();
    expect(issue.suggestion).toBeUndefined();
  });

  it("rejects invalid severity values", () => {
    expect(() =>
      reviewSeveritySchema.parse("warning"),
    ).toThrowErrorMatchingInlineSnapshot(`
      [ZodError: [
        {
          "code": "invalid_value",
          "values": [
            "low",
            "medium",
            "high",
            "critical"
          ],
          "path": [],
          "message": "Invalid option: expected one of \\"low\\"|\\"medium\\"|\\"high\\"|\\"critical\\""
        }
      ]]
    `);
  });

  it("rejects invalid category values", () => {
    expect(() => reviewCategorySchema.parse("maintainability")).toThrow();
  });

  it("rejects scores outside the supported range", () => {
    expect(() =>
      reviewResultSchema.parse({
        issues: [],
        summary: "Invalid score",
        overallScore: 101,
      }),
    ).toThrow();
  });

  it("rejects non-positive line numbers", () => {
    expect(() =>
      reviewIssueSchema.parse({
        severity: "medium",
        category: "bug",
        file: "src/index.ts",
        line: 0,
        description: "Line numbers should be one-based.",
      }),
    ).toThrow();
  });
});
