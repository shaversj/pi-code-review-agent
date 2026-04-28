import type { ReviewIssue, ReviewResult, ReviewSeverity } from "./reviewSchema";

export interface ReviewUsageSummary {
  turns: number;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  totalTokens: number;
  costUsd: number;
}

// Exported for the CLI entrypoint so review reports can include token/cost stats.

const SEVERITY_ORDER: ReviewSeverity[] = ["critical", "high", "medium", "low"];

const SEVERITY_STYLES: Record<ReviewSeverity, { label: string }> = {
  critical: { label: "CRITICAL" },
  high: { label: "HIGH" },
  medium: { label: "MEDIUM" },
  low: { label: "LOW" },
};

function groupIssuesBySeverity(issues: ReviewIssue[]): Map<ReviewSeverity, ReviewIssue[]> {
  const grouped = new Map<ReviewSeverity, ReviewIssue[]>();

  for (const severity of SEVERITY_ORDER) {
    grouped.set(severity, []);
  }

  for (const issue of issues) {
    grouped.get(issue.severity)?.push(issue);
  }

  return grouped;
}

function formatIssue(issue: ReviewIssue): string[] {
  const location = issue.line === undefined ? issue.file : `${issue.file}:${issue.line}`;
  const lines = [`[${issue.category}] ${location}`, `  ${issue.description}`];

  if (issue.suggestion !== undefined) {
    lines.push(`  Suggestion: ${issue.suggestion}`);
  }

  return lines;
}

export function formatReviewResults(
  result: ReviewResult,
  usage?: ReviewUsageSummary,
): string {
  const separator = "=".repeat(50);
  const lines: string[] = [
    separator,
    "REVIEW RESULTS",
    separator,
    "",
    `Score: ${result.overallScore}/100`,
    `Issues Found: ${result.issues.length}`,
    "",
    `Summary: ${result.summary}`,
  ];

  if (usage) {
    lines.push("");
    lines.push("Token Usage:");
    lines.push(`  Turns: ${usage.turns}`);
    lines.push(`  Input: ${usage.inputTokens}`);
    lines.push(`  Output: ${usage.outputTokens}`);
    lines.push(`  Cache Write: ${usage.cacheWriteTokens}`);
    lines.push(`  Cache Read: ${usage.cacheReadTokens}`);
    lines.push(`  Total: ${usage.totalTokens}`);
    lines.push(`  Cost (USD): ${usage.costUsd.toFixed(6)}`);
  }

  const grouped = groupIssuesBySeverity(result.issues);

  for (const severity of SEVERITY_ORDER) {
    const issues = grouped.get(severity) ?? [];

    if (issues.length === 0) {
      continue;
    }

    lines.push("");
    lines.push(`${SEVERITY_STYLES[severity].label} (${issues.length})`);
    lines.push("-".repeat(30));

    for (const issue of issues) {
      lines.push("");
      lines.push(...formatIssue(issue));
    }
  }

  return `${lines.join("\n")}\n`;
}
