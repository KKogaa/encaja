import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { askGemini } from "./gemini";
import { apiKeyVariable, isGemini } from "./providers";
import { redactContacts } from "./redact";

export type ModelSettings = {
  model: string;
  timeoutMs: number;
  maxRetries: number;
  maxTokens: number;
  effort?: "low" | "medium" | "high";
};

export async function askModel<Schema extends z.ZodType>({
  settings,
  instructions,
  message,
  schema,
}: {
  settings: ModelSettings;
  instructions: string;
  message: string;
  schema: Schema;
}): Promise<z.infer<Schema> | undefined> {
  const apiKey = process.env[apiKeyVariable(settings.model)];
  if (!apiKey) return undefined;
  const content = redactContacts(message);
  if (isGemini(settings.model))
    return askGemini({
      apiKey,
      settings,
      instructions,
      message: content,
      schema,
    });
  try {
    const { model, timeoutMs, maxRetries, maxTokens, effort } = settings;
    const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries });
    const response = await client.messages.parse({
      model,
      max_tokens: maxTokens,
      system: instructions,
      messages: [{ role: "user", content }],
      output_config: { format: zodOutputFormat(schema), effort },
    });
    if (response.stop_reason === "end_turn")
      return response.parsed_output ?? undefined;
    console.warn("The model did not finish", response.stop_reason);
  } catch (error) {
    if (!(error instanceof Anthropic.AnthropicError)) throw error;
    // The error's message can quote the answer, so only its type is logged.
    const status = error instanceof Anthropic.APIError ? error.status : "";
    console.warn("The model cannot answer", error.constructor.name, status);
  }
  return undefined;
}
