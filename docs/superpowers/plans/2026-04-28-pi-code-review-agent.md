# Pi Code Review Agent Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a local `npx tsx codeReview.ts` review runner that uses `pi-coding-agent` to review the current project root and print a structured report.

**Architecture:** Keep the implementation small and close to the source Python script. A thin CLI entrypoint will invoke a single review run, validate the structured result with `zod`, and render a readable terminal report while streaming best-effort progress updates.

**Tech Stack:** TypeScript, Node.js, `tsx`, `zod`, `vitest`, `@mariozechner/pi-coding-agent`, `@mariozechner/pi-ai`

---

## File Structure

Planned files and responsibilities:

- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`
- Create: `codeReview.ts`
- Create: `src/reviewSchema.ts`
- Create: `src/printResults.ts`
- Create: `src/reviewRunner.ts`
- Create: `src/env.ts`
- Create: `tests/reviewSchema.test.ts`
- Create: `tests/printResults.test.ts`
- Create: `tests/reviewRunner.test.ts`
- Create: `examples/vulnerable-app/app.py`

Responsibility map:

- `codeReview.ts`: CLI entrypoint and top-level error handling.
- `src/reviewSchema.ts`: `zod` schemas and TypeScript types for issues and results.
- `src/printResults.ts`: terminal rendering and severity grouping.
- `src/reviewRunner.ts`: `pi-coding-agent` invocation, event streaming hooks, and result parsing.
- `src/env.ts`: explicit environment/config validation.
- `tests/*.test.ts`: unit coverage for schema, formatting, and runner behavior.
- `examples/vulnerable-app/app.py`: intentionally vulnerable sample used for manual smoke testing.

### Task 1: Scaffold the TypeScript project

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vitest.config.ts`

- [ ] **Step 1: Write the failing project bootstrap check**

Create `package.json` with missing scripts on purpose first so the install is explicit and the first run fails fast if a script is referenced incorrectly later:

```json
{
  "name": "pi-code-review-agent",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "review": "tsx codeReview.ts"
  }
}
```

- [ ] **Step 2: Add compiler and test runner configuration**

Create `tsconfig.json`:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "forceConsistentCasingInFileNames": true,
    "skipLibCheck": true,
    "resolveJsonModule": true,
    "types": ["node", "vitest/globals"],
    "outDir": "dist"
  },
  "include": ["codeReview.ts", "src/**/*.ts", "tests/**/*.ts"]
}
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    coverage: {
      reporter: ["text", "html"],
    },
  },
});
```

- [ ] **Step 3: Install the minimum dependencies**

Run:

```bash
    npm install @mariozechner/pi-coding-agent @mariozechner/pi-ai zod
npm install -D typescript tsx vitest @types/node
```

Expected: packages install successfully and `package-lock.json` is created.

- [ ] **Step 4: Verify the empty test harness runs**

Run:

```bash
npm test
```

Expected: Vitest starts successfully and exits with “No test files found” or equivalent until Task 2 adds tests.

- [ ] **Step 5: Commit the scaffold**

Run:

```bash
git add package.json package-lock.json tsconfig.json vitest.config.ts
git commit -m "chore: scaffold typescript review runner"
```

Expected: one commit containing the initial toolchain setup.

### Task 2: Implement and test the review schema

**Files:**
- Create: `src/reviewSchema.ts`
- Create: `tests/reviewSchema.test.ts`

- [ ] **Step 1: Write schema tests first**

Create `tests/reviewSchema.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { reviewResultSchema } from "../src/reviewSchema";

describe("reviewResultSchema", () => {
  it("accepts a valid review payload", () => {
    const result = reviewResultSchema.parse({
      issues: [
        {
          severity: "high",
          category: "security",
          file: "src/auth.ts",
          line: 12,
          description: "SQL query is built with unsanitized user input.",
          suggestion: "Use parameterized queries.",
        },
      ],
      summary: "One high-severity issue found.",
      overallScore: 72,
    });

    expect(result.issues).toHaveLength(1);
    expect(result.overallScore).toBe(72);
  });

  it("rejects invalid severities", () => {
    expect(() =>
      reviewResultSchema.parse({
        issues: [
          {
            severity: "urgent",
            category: "security",
            file: "src/auth.ts",
            description: "Bad severity value.",
          },
        ],
        summary: "Invalid issue payload.",
        overallScore: 10,
      }),
    ).toThrow();
  });

  it("rejects scores outside the expected range", () => {
    expect(() =>
      reviewResultSchema.parse({
        issues: [],
        summary: "Score is too high.",
        overallScore: 101,
      }),
    ).toThrow();
  });
});
```

- [ ] **Step 2: Run the schema tests to verify they fail**

Run:

```bash
npm test -- tests/reviewSchema.test.ts
```

Expected: FAIL with module resolution errors because `src/reviewSchema.ts` does not exist yet.

- [ ] **Step 3: Implement the schema and types**

Create `src/reviewSchema.ts`:

```ts
import { z } from "zod";

export const reviewIssueSchema = z.object({
  severity: z.enum(["low", "medium", "high", "critical"]),
  category: z.enum(["bug", "security", "performance", "style"]),
  file: z.string().min(1),
  line: z.number().int().positive().optional(),
  description: z.string().min(1),
  suggestion: z.string().min(1).optional(),
});

export const reviewResultSchema = z.object({
  issues: z.array(reviewIssueSchema),
  summary: z.string().min(1),
  overallScore: z.number().min(0).max(100),
});

export type ReviewIssue = z.infer<typeof reviewIssueSchema>;
export type ReviewResult = z.infer<typeof reviewResultSchema>;
```

- [ ] **Step 4: Run the schema tests to verify they pass**

Run:

```bash
npm test -- tests/reviewSchema.test.ts
```

Expected: PASS with 3 passing tests.

- [ ] **Step 5: Commit the schema**

Run:

```bash
git add src/reviewSchema.ts tests/reviewSchema.test.ts
git commit -m "feat: add review result schema"
```

Expected: one commit containing the typed review result contract.

### Task 3: Implement and test result formatting

**Files:**
- Create: `src/printResults.ts`
- Create: `tests/printResults.test.ts`

- [ ] **Step 1: Write formatter tests first**

Create `tests/printResults.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import type { ReviewResult } from "../src/reviewSchema";
import { formatReviewReport } from "../src/printResults";

const baseResult: ReviewResult = {
  issues: [],
  summary: "No issues found.",
  overallScore: 100,
};

describe("formatReviewReport", () => {
  it("renders an empty review result", () => {
    const output = formatReviewReport(baseResult);

    expect(output).toContain("REVIEW RESULTS");
    expect(output).toContain("Score: 100/100");
    expect(output).toContain("Issues Found: 0");
  });

  it("renders issues grouped by severity", () => {
    const output = formatReviewReport({
      ...baseResult,
      overallScore: 60,
      summary: "Mixed findings.",
      issues: [
        {
          severity: "medium",
          category: "style",
          file: "src/example.ts",
          description: "Readability issue.",
        },
        {
          severity: "critical",
          category: "security",
          file: "src/auth.ts",
          line: 7,
          description: "Hard-coded secret exposure.",
          suggestion: "Load the secret from environment variables.",
        },
      ],
    });

    expect(output).toContain("CRITICAL (1)");
    expect(output).toContain("MEDIUM (1)");
    expect(output).toContain("[security] src/auth.ts:7");
  });

  it("omits optional fields when not present", () => {
    const output = formatReviewReport({
      ...baseResult,
      issues: [
        {
          severity: "low",
          category: "style",
          file: "src/example.ts",
          description: "Minor issue.",
        },
      ],
    });

    expect(output).not.toContain("Suggestion:");
  });
});
```

- [ ] **Step 2: Run the formatter tests to verify they fail**

Run:

```bash
npm test -- tests/printResults.test.ts
```

Expected: FAIL because `src/printResults.ts` does not exist yet.

- [ ] **Step 3: Implement the formatter**

Create `src/printResults.ts`:

```ts
import type { ReviewIssue, ReviewResult } from "./reviewSchema";

const severityOrder: ReviewIssue["severity"][] = [
  "critical",
  "high",
  "medium",
  "low",
];

export function formatReviewReport(result: ReviewResult): string {
  const lines: string[] = [];
  const separator = "=".repeat(50);

  lines.push("");
  lines.push(separator);
  lines.push("REVIEW RESULTS");
  lines.push(separator);
  lines.push("");
  lines.push(`Score: ${result.overallScore}/100`);
  lines.push(`Issues Found: ${result.issues.length}`);
  lines.push("");
  lines.push(`Summary: ${result.summary}`);
  lines.push("");

  for (const severity of severityOrder) {
    const issues = result.issues.filter((issue) => issue.severity === severity);
    if (issues.length === 0) {
      continue;
    }

    lines.push(`${severity.toUpperCase()} (${issues.length})`);
    lines.push("-".repeat(30));

    for (const issue of issues) {
      const location = issue.line ? `${issue.file}:${issue.line}` : issue.file;
      lines.push("");
      lines.push(`[${issue.category}] ${location}`);
      lines.push(`  ${issue.description}`);
      if (issue.suggestion) {
        lines.push(`  Suggestion: ${issue.suggestion}`);
      }
    }

    lines.push("");
  }

  return lines.join("\n");
}
```

- [ ] **Step 4: Run the formatter tests to verify they pass**

Run:

```bash
npm test -- tests/printResults.test.ts
```

Expected: PASS with 3 passing tests.

- [ ] **Step 5: Commit the formatter**

Run:

```bash
git add src/printResults.ts tests/printResults.test.ts
git commit -m "feat: add terminal review report formatting"
```

Expected: one commit containing the report renderer.

### Task 4: Implement the runner with environment validation and structured result parsing

**Files:**
- Create: `src/env.ts`
- Create: `src/reviewRunner.ts`
- Create: `tests/reviewRunner.test.ts`

- [ ] **Step 1: Write runner tests first**

Create `tests/reviewRunner.test.ts`:

```ts
import { describe, expect, it, vi } from "vitest";
import { reviewResultSchema } from "../src/reviewSchema";
import { parseReviewPayload } from "../src/reviewRunner";
import { getRequiredEnv } from "../src/env";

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
```

- [ ] **Step 2: Run the runner tests to verify they fail**

Run:

```bash
npm test -- tests/reviewRunner.test.ts
```

Expected: FAIL because `src/env.ts` and `src/reviewRunner.ts` do not exist yet.

- [ ] **Step 3: Implement environment validation**

Create `src/env.ts`:

```ts
export function getRequiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} environment variable is required`);
  }
  return value;
}
```

- [ ] **Step 4: Implement the runner helpers and live review function**

Create `src/reviewRunner.ts`:

```ts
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
```

- [ ] **Step 5: Run the runner tests to verify they pass**

Run:

```bash
npm test -- tests/reviewRunner.test.ts
```

Expected: PASS with 5 passing tests.

- [ ] **Step 6: Commit the runner helpers**

Run:

```bash
git add src/env.ts src/reviewRunner.ts tests/reviewRunner.test.ts
git commit -m "feat: add review runner helpers"
```

Expected: one commit containing config validation and payload parsing.

### Task 5: Implement the CLI entrypoint and the vulnerable example fixture

**Files:**
- Create: `codeReview.ts`
- Create: `examples/vulnerable-app/app.py`

- [ ] **Step 1: Add the vulnerable smoke-test fixture**

Create `examples/vulnerable-app/app.py`:

```py
def process_users(users):
    for i in range(len(users) + 1):
        print(users[i]["name"].upper())


def connect_to_db(password: str):
    connection_string = f"postgres://admin:{password}@localhost/db"
    print("Connecting with:", connection_string)


def get_user_by_name(cursor, username: str):
    query = f"SELECT * FROM users WHERE username = '{username}'"
    cursor.execute(query)
    return cursor.fetchone()


async def fetch_data(url):
    response = await fetch(url)
    return response.json()
```

- [ ] **Step 2: Implement the CLI entrypoint**

Create `codeReview.ts`:

```ts
import { getModel } from "@mariozechner/pi-ai";
import {
  AuthStorage,
  createAgentSession,
  ModelRegistry,
  readOnlyTools,
  SessionManager,
} from "@mariozechner/pi-coding-agent";
import { formatReviewReport } from "./src/printResults";
import { getRequiredEnv } from "./src/env";
import { runReview, type ReviewEventHandler } from "./src/reviewRunner";

async function runPiCodingAgentReview(
  prompt: string,
  onEvent: ReviewEventHandler,
): Promise<unknown> {
  const modelName = getRequiredEnv("MODEL_NAME");
  const authStorage = AuthStorage.create();
  const modelRegistry = ModelRegistry.create(authStorage);
  const model = getModel("anthropic", modelName);

  if (!model) {
    throw new Error(`MODEL_NAME is not a known built-in Anthropic model: ${modelName}`);
  }

  const { session } = await createAgentSession({
    cwd: process.cwd(),
    model,
    thinkingLevel: "medium",
    authStorage,
    modelRegistry,
    tools: readOnlyTools,
    sessionManager: SessionManager.inMemory(),
  });

  let finalText = "";
  const unsubscribe = session.subscribe((event) => {
    if (
      event.type === "message_update" &&
      event.assistantMessageEvent.type === "text_delta"
    ) {
      finalText += event.assistantMessageEvent.delta;
      return;
    }

    if (event.type === "tool_execution_start") {
      onEvent(`Tool: ${event.toolName}`);
    }
  });

  try {
    onEvent(`Using model: ${modelName}`);
    await session.prompt(prompt);
    return finalText;
  } finally {
    unsubscribe();
    session.dispose();
  }
}

async function main(): Promise<void> {
  console.log(`Reviewing all code under ${process.cwd()}...`);

  const result = await runReview(runPiCodingAgentReview, (message) => {
    console.log(message);
  });

  console.log(formatReviewReport(result));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
```

- [ ] **Step 3: Run the full test suite**

Run:

```bash
npm test
```

Expected: PASS for all unit tests. The CLI file itself is intentionally not live-tested yet because the real `pi-coding-agent` call is still a thin integration point.

- [ ] **Step 4: Perform a manual smoke test against the example fixture**

Run:

```bash
MODEL_NAME=test-model npx tsx codeReview.ts
```

Expected: the script prints the startup message and then fails with `MODEL_NAME is not a known built-in Anthropic model: test-model`. This confirms the CLI and config validation path are wired before a live model run.

- [ ] **Step 5: Run the live smoke test with a real model**

Run:

```bash
MODEL_NAME=<real-model> npx tsx codeReview.ts
```

Expected: the script reviews the current project, streams best-effort progress, and prints a validated report. When run from the repo root, it should be able to inspect `examples/vulnerable-app/app.py` and surface at least the indexing bug, secret exposure, SQL injection, and unchecked async/network handling issues.

- [ ] **Step 6: Commit the CLI and example fixture**

Run:

```bash
git add codeReview.ts examples/vulnerable-app/app.py
git commit -m "feat: add local code review command"
```

Expected: one commit containing the entrypoint and smoke-test fixture.

## Self-Review

Spec coverage:

- Manual local command: covered in Tasks 1 and 5.
- `pi-coding-agent` runtime: covered in Task 5.
- Structured schema/types: covered in Task 2.
- Terminal formatting: covered in Task 3.
- Error handling and payload validation: covered in Task 4 and Task 5.
- Example vulnerable fixture for smoke testing: covered in Task 5.

Placeholder scan:

- No placeholder implementation steps remain. The `pi-coding-agent` integration path is grounded in the official SDK APIs: `createAgentSession()`, `AuthStorage.create()`, `ModelRegistry.create()`, `SessionManager.inMemory()`, `readOnlyTools`, and session event subscriptions.

Type consistency:

- `ReviewIssue`, `ReviewResult`, `reviewResultSchema`, `formatReviewReport`, `getRequiredEnv`, `parseReviewPayload`, and `runReview` use consistent names across tasks.
