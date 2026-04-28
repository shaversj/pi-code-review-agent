# Pi Code Review Agent Design

## Overview

This document defines the v1 design for recreating the behavior of the local review runner in `shaversj/claude-code-review-agent`, but implemented with `pi-coding-agent` and invoked manually from TypeScript via a command such as:

```bash
npx tsx codeReview.ts
```

The scope is intentionally narrow. The first version performs a single structured review run over the current project root and prints review findings to stdout. It does not implement GitHub PR review posting, webhook automation, `CLAUDE.md` loading, or explicit multi-reviewer orchestration.

## Goals

- Provide a manual local review command for the checked-out project.
- Use `pi-coding-agent` as the review runtime.
- Mirror the source repo's implementation style: one top-level review run with structured output.
- Produce a typed review result with issues, summary, and score.
- Stream intermediate progress to the terminal during the run.

## Non-Goals

- GitHub PR review submission or comment posting.
- Webhook-driven or background automation.
- `CLAUDE.md` discovery or repository guideline ingestion.
- Dedicated git context or PR metadata orchestration.
- Explicit reviewer fan-out with separate review personas.

## Architecture

V1 should be a small TypeScript program centered around a single review invocation. Most behavior should live in the `pi-coding-agent` runtime rather than in custom orchestration code.

Planned modules:

- `codeReview.ts`: entrypoint, review invocation, streaming event handling, top-level error handling.
- `reviewSchema.ts`: schema definitions and TypeScript types for review results.
- `printResults.ts`: terminal formatting, severity grouping, and summary rendering.
- Optional `env.ts`: configuration validation if `pi-coding-agent` requires explicit environment checks.

The design intentionally avoids building a broad framework around the agent. The script should remain focused on starting a review, collecting the final structured payload, validating it, and rendering the result.

## Review Data Model

The structured output should closely mirror the Python implementation.

`ReviewIssue` fields:

- `severity`: one of `low`, `medium`, `high`, `critical`
- `category`: one of `bug`, `security`, `performance`, `style`
- `file`: string path to the affected file
- `line`: optional line number
- `description`: human-readable issue description
- `suggestion`: optional suggested fix or improvement

`ReviewResult` fields:

- `issues`: array of `ReviewIssue`
- `summary`: short high-level summary of the review
- `overallScore`: numeric score from 0 to 100

TypeScript should use a single schema system, preferably `zod`, so validation and static typing stay aligned.

## Runtime Flow

1. Start in the current working directory.
2. Validate required configuration for the agent runtime.
3. Construct the structured output schema for the review result.
4. Start a single `pi-coding-agent` review run over the current project root.
5. Use one review prompt that asks the agent to recursively inspect project source code for:
   - bugs and potential crashes
   - security vulnerabilities
   - performance issues
   - code quality improvements
6. Stream intermediate agent progress and tool activity to stdout when available.
7. On completion, collect the final structured payload.
8. Validate the payload against the review schema.
9. Print a formatted report showing:
   - overall score
   - issue count
   - summary
   - issues grouped by severity

## Prompting Strategy

The prompt should remain simple and close in spirit to the source implementation. It should instruct the agent to review all source code under the current project root, recurse into nested directories, and provide specific file names and line numbers where possible.

The script should rely on the runtime's native capabilities for tool use or subtasking if available. V1 does not define explicit reviewer roles or custom orchestration steps.

## Terminal Output

The terminal output should prioritize clarity:

- A short startup line announcing the current review target
- Best-effort progress updates as the agent runs
- A final report with:
  - overall score
  - issue count
  - summary
  - grouped issues by severity

Formatting can include simple styling such as section separators and severity labels. Optional fields like line number or suggestion should only be printed when present.

If no issues are found, the script should still print a valid review report with an empty issue list.

## Error Handling

V1 should fail fast and visibly.

Handled error cases:

- missing required environment or model configuration
- runtime failure during the review run
- missing structured output
- malformed structured output
- agent returns text that cannot be validated as a review result

Handling rules:

- Configuration failures should print an actionable message and exit non-zero.
- Runtime failures should print the error and exit non-zero.
- Structured output validation is mandatory.
- If the runtime exposes a raw text fallback, the script may attempt one parse pass before failing.
- Progress/event rendering must be best-effort only and must not break the run if formatting fails.

## Testing Strategy

Testing should focus on the code owned by this project.

Unit tests should cover:

- schema validation for valid and invalid payloads
- formatting behavior for:
  - zero issues
  - mixed severities
  - missing optional fields
- helper parsing behavior if helper utilities are introduced
- configuration validation behavior

V1 should not try to unit test the model's review quality or exact live streaming behavior.

Manual verification should include at least one smoke test on a small repository with intentionally reviewable issues to confirm:

- the script runs successfully
- progress is visible
- the final payload validates
- the report is readable and correctly grouped

To support this, the project should include a small example fixture folder with intentionally vulnerable or low-quality code that the review runner can analyze during manual testing. This fixture should be clearly marked as test/example content, not production code.

Recommended fixture shape:

- `examples/vulnerable-app/`
- one or more small source files containing deliberate issues such as:
  - out-of-bounds indexing
  - SQL injection
  - secret exposure through logging or string construction
  - unchecked network/data handling

The example provided by the user is an appropriate seed for this fixture and should be adapted into the example folder during implementation.

## Future Extensions

The v1 structure should leave room for later additions without forcing them now:

- GitHub review comment posting
- alternate output formats such as JSON
- richer confidence or scoring controls
- explicit multi-reviewer orchestration
- additional categories or custom review profiles

These are deferred on purpose so the first implementation stays close to the source repo's real implementation pattern.
