import "dotenv/config";
import { getModels, getProviders, type KnownProvider, type Static, type TSchema } from "@mariozechner/pi-ai";
import {
  AuthStorage,
  createAgentSession,
  createFindToolDefinition,
  createGrepToolDefinition,
  createLsToolDefinition,
  ModelRegistry,
  SessionManager,
  type ToolDefinition,
  createReadToolDefinition,
} from "@mariozechner/pi-coding-agent";
import { getRequiredEnv } from "./src/env";
import { formatReviewResults } from "./src/printResults";
import { getProtectedPathError, isProtectedPath } from "./src/protectedPaths";
import { runReview, type ReviewEventHandler } from "./src/reviewRunner";
import { createStructuredOutputTool } from "./src/structuredOutputTool";

interface ReviewUsageSummary {
  turns: number;
  inputTokens: number;
  outputTokens: number;
  cacheWriteTokens: number;
  cacheReadTokens: number;
  totalTokens: number;
  costUsd: number;
}

function getAssistantText(session: { state: { messages: unknown[] } }): string {
  const messages = session.state.messages;
  const lastMessage = messages[messages.length - 1];

  if (
    !lastMessage ||
    typeof lastMessage !== "object" ||
    !("role" in lastMessage) ||
    lastMessage.role !== "assistant" ||
    !("content" in lastMessage) ||
    !Array.isArray(lastMessage.content)
  ) {
    return "";
  }

  return lastMessage.content
    .filter(
      (item): item is { type: "text"; text: string } =>
        typeof item === "object" &&
        item !== null &&
        "type" in item &&
        item.type === "text" &&
        "text" in item &&
        typeof item.text === "string",
    )
    .map((item) => item.text)
    .join("");
}

function summarizeToolArgs(args: unknown): string {
  if (!args || typeof args !== "object") {
    return "";
  }

  const values = args as Record<string, unknown>;

  for (const key of ["path", "file", "filePath", "pattern", "glob", "command", "cmd"]) {
    const value = values[key];
    if (typeof value === "string" && value.length > 0) {
      return value;
    }
  }

  const parts = Object.entries(values)
    .filter(([, value]) => typeof value === "string" || typeof value === "number")
    .slice(0, 3)
    .map(([key, value]) => `${key}=${String(value)}`);

  return parts.join(", ");
}

function withProtectedPathGuard<TParams extends TSchema, TDetails, TState>(
  definition: ToolDefinition<TParams, TDetails, TState>,
): ToolDefinition<TParams, TDetails, TState> {
  return {
    ...definition,
    async execute(toolCallId, params, signal, onUpdate, ctx) {
      const toolParams = params as Static<TParams> & { path?: string };

      if (isProtectedPath(toolParams.path, process.cwd())) {
        throw new Error(getProtectedPathError(toolParams.path!));
      }

      return definition.execute(toolCallId, params, signal, onUpdate, ctx);
    },
  };
}

function createProtectedReadOnlyToolDefinitions(cwd: string): ToolDefinition<any>[] {
  return [
    withProtectedPathGuard(createReadToolDefinition(cwd)) as ToolDefinition<any>,
    withProtectedPathGuard(createGrepToolDefinition(cwd)) as ToolDefinition<any>,
    withProtectedPathGuard(createFindToolDefinition(cwd)) as ToolDefinition<any>,
    withProtectedPathGuard(createLsToolDefinition(cwd)) as ToolDefinition<any>,
  ];
}

async function runPiCodingAgentReview(
  prompt: string,
  onEvent: ReviewEventHandler,
): Promise<{ payload: unknown; usage: ReviewUsageSummary }> {
  const cwd = process.cwd();
  const modelProvider = (process.env.MODEL_PROVIDER ?? "anthropic") as KnownProvider;
  const modelName = getRequiredEnv("MODEL_NAME");
  const authStorage = AuthStorage.create();
  const modelRegistry = ModelRegistry.create(authStorage);
  const knownProviders = new Set<KnownProvider>(getProviders());

  if (!knownProviders.has(modelProvider)) {
    throw new Error(`MODEL_PROVIDER is not a known provider: ${modelProvider}`);
  }

  const model = getModels(modelProvider).find(
    (candidate) => candidate.id === modelName,
  );

  if (!model) {
    throw new Error(
      `MODEL_NAME is not a known built-in model for provider ${modelProvider}: ${modelName}`,
    );
  }

  const protectedReadOnlyTools = createProtectedReadOnlyToolDefinitions(cwd);
  const structuredOutputTool = createStructuredOutputTool();
  const customTools = [...protectedReadOnlyTools, structuredOutputTool];
  const { session } = await createAgentSession({
    cwd,
    model,
    thinkingLevel: "medium",
    authStorage,
    modelRegistry,
    noTools: "all",
    tools: customTools.map((tool) => tool.name),
    customTools,
    sessionManager: SessionManager.inMemory(cwd),
  });

  let finalText = "";
  let structuredPayload: unknown;
  const unsubscribe = session.subscribe((event) => {
    if (
      event.type === "message_update" &&
      event.assistantMessageEvent.type === "text_delta"
    ) {
      finalText += event.assistantMessageEvent.delta;
      return;
    }

    if (event.type === "tool_execution_start") {
      const detail = summarizeToolArgs(event.args);
      onEvent(detail ? `Tool: ${event.toolName} - ${detail}` : `Tool: ${event.toolName}`);
    }

    if (event.type === "tool_execution_end" && event.toolName === "structured_output") {
      structuredPayload = (event.result as { details?: unknown } | undefined)?.details;
    }
  });

  try {
    onEvent(`Using model: ${modelProvider}/${modelName}`);
    await session.prompt(prompt);

    const stats = session.getSessionStats();
    return {
      payload: structuredPayload ?? (finalText || getAssistantText(session)),
      usage: {
        turns: stats.assistantMessages,
        inputTokens: stats.tokens.input,
        outputTokens: stats.tokens.output,
        cacheWriteTokens: stats.tokens.cacheWrite,
        cacheReadTokens: stats.tokens.cacheRead,
        totalTokens: stats.tokens.total,
        costUsd: stats.cost,
      },
    };
  } finally {
    unsubscribe();
    session.dispose();
  }
}

async function main(): Promise<void> {
  console.log(`Reviewing all code under ${process.cwd()}...`);

  // Usage is filled once the review session completes.
  let usage: ReviewUsageSummary | undefined;
  const result = await runReview(async (prompt, onEvent) => {
    const reviewRun = await runPiCodingAgentReview(prompt, onEvent);
    usage = reviewRun.usage;
    return reviewRun.payload;
  }, (message) => {
    console.log(message);
  });

  process.stdout.write(
    (formatReviewResults as unknown as (result: typeof result, usage?: ReviewUsageSummary) => string)(
      result,
      usage,
    ),
  );
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
