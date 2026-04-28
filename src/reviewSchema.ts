import { z } from "zod";

export const reviewSeveritySchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);

export const reviewCategorySchema = z.enum([
  "bug",
  "security",
  "performance",
  "style",
]);

export const reviewIssueSchema = z.object({
  severity: reviewSeveritySchema,
  category: reviewCategorySchema,
  file: z.string().trim().min(1),
  line: z.number().int().min(1).optional(),
  description: z.string().trim().min(1),
  suggestion: z.string().trim().min(1).optional(),
});

export const reviewResultSchema = z.object({
  issues: z.array(reviewIssueSchema),
  summary: z.string().trim().min(1),
  overallScore: z.number().min(0).max(100),
});

export type ReviewSeverity = z.infer<typeof reviewSeveritySchema>;
export type ReviewCategory = z.infer<typeof reviewCategorySchema>;
export type ReviewIssue = z.infer<typeof reviewIssueSchema>;
export type ReviewResult = z.infer<typeof reviewResultSchema>;
