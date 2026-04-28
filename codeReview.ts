import "dotenv/config";
import { getModels } from "@mariozechner/pi-ai";
import {
  AuthStorage,
  createAgentSession,
  createReadOnlyTools,
  ModelRegistry,
  SessionManager,
} from "@mariozechner/pi-coding-agent";
import { getRequiredEnv } from "./src/env";
import { formatReviewResults } from "./src/printResults";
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

async function runPiCodingAgentReview(
  prompt: string,
  onEvent: ReviewEventHandler,
): Promise<unknown> {
  const modelName = getRequiredEnv("MODEL_NAME");
  const authStorage = AuthStorage.create();
  const modelRegistry = ModelRegistry.create(authStorage);
  const model = getModels("anthropic").find(
    (candidate) => candidate.id === modelName,
  );

  if (!model) {
    throw new Error(
      `MODEL_NAME is not a known built-in Anthropic model: ${modelName}`,
    );
  }

  const readOnlyToolNames = createReadOnlyTools(process.cwd()).map(
    (tool) => tool.name,
  );
  const { session } = await createAgentSession({
    cwd: process.cwd(),
    model,
    thinkingLevel: "medium",
    authStorage,
    modelRegistry,
    tools: readOnlyToolNames,
    sessionManager: SessionManager.inMemory(process.cwd()),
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
