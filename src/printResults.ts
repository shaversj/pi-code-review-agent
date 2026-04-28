import type { ReviewIssue, ReviewResult, ReviewSeverity } from "./reviewSchema";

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

export function formatReviewResults(result: ReviewResult): string {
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
