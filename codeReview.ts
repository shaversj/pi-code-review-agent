import "dotenv/config";
import { getModels, getProviders } from "@mariozechner/pi-ai";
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

function withProtectedPathGuard<TParams extends { path?: string }>(
  definition: ToolDefinition<any>,
): ToolDefinition<any> {
  return {
    ...definition,
    async execute(toolCallId, params, signal, onUpdate, ctx) {
      if (isProtectedPath(params.path, process.cwd())) {
        throw new Error(getProtectedPathError(params.path!));
      }

      return definition.execute(toolCallId, params, signal, onUpdate, ctx);
    },
  };
}

function createProtectedReadOnlyToolDefinitions(cwd: string): ToolDefinition<any>[] {
  return [
    withProtectedPathGuard(createReadToolDefinition(cwd)),
    withProtectedPathGuard(createGrepToolDefinition(cwd)),
    withProtectedPathGuard(createFindToolDefinition(cwd)),
    withProtectedPathGuard(createLsToolDefinition(cwd)),
  ];
}

async function runPiCodingAgentReview(
  prompt: string,
  onEvent: ReviewEventHandler,
): Promise<unknown> {
  const cwd = process.cwd();
  const modelProvider = process.env.MODEL_PROVIDER ?? "anthropic";
  const modelName = getRequiredEnv("MODEL_NAME");
  const authStorage = AuthStorage.create();
  const modelRegistry = ModelRegistry.create(authStorage);
  const knownProviders = new Set(getProviders());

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
  const { session } = await createAgentSession({
    cwd,
    model,
    thinkingLevel: "medium",
    authStorage,
    modelRegistry,
    noTools: "all",
    tools: protectedReadOnlyTools.map((tool) => tool.name),
    customTools: protectedReadOnlyTools,
    sessionManager: SessionManager.inMemory(cwd),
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
    onEvent(`Using model: ${modelProvider}/${modelName}`);
    await session.prompt(prompt);

    return finalText || getAssistantText(session);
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

  process.stdout.write(formatReviewResults(result));
}

main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
  process.exitCode = 1;
});
