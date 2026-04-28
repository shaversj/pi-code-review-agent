import { describe, expect, it } from "vitest";
import { getRequiredEnv } from "../src/env";
import { parseReviewPayload } from "../src/reviewRunner";
import { reviewResultSchema } from "../src/reviewSchema";

describe("getRequiredEnv", () => {
  it("returns an environment variable when present", () => {
    process.env.MODEL_NAME = "test-model";
    expect(getRequiredEnv("MODEL_NAME")).toBe("test-model");
  });

  it("throws when an environment variable is missing", () => {
    delete process.env.MISSING_VALUE;
    expect(() => getRequiredEnv("MISSING_VALUE")).toThrow(
      "MISSING_VALUE environment variable is required",
    );
  });
});

describe("parseReviewPayload", () => {
  it("parses a plain object payload", () => {
    const result = parseReviewPayload({
      issues: [],
      summary: "Clean run.",
      overallScore: 100,
    });

    expect(result).toEqual(
      reviewResultSchema.parse({
        issues: [],
        summary: "Clean run.",
        overallScore: 100,
      }),
    );
  });

  it("parses a JSON string payload", () => {
    const result = parseReviewPayload(
      JSON.stringify({
        issues: [],
        summary: "From JSON.",
        overallScore: 90,
      }),
    );

    expect(result.overallScore).toBe(90);
  });

  it("throws on invalid JSON", () => {
    expect(() => parseReviewPayload("{bad json")).toThrow(
      "Unable to parse review result payload",
    );
  });
});
