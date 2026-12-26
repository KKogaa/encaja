import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModelSettings } from "./ask-model";

export async function withClaude<Result>(
  apiKey: string,
  { timeoutMs, maxRetries }: ModelSettings,
  ask: (client: Anthropic) => Promise<Result>,
): Promise<Result | undefined> {
  try {
    return await ask(new Anthropic({ apiKey, timeout: timeoutMs, maxRetries }));
  } catch (error) {
    if (!(error instanceof Anthropic.AnthropicError)) throw error;
    // The error's message can quote the answer, so only its type is logged.
    const status = error instanceof Anthropic.APIError ? error.status : "";
    console.warn("The model cannot answer", error.constructor.name, status);
    return undefined;
  }
}
