import "server-only";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { withClaude } from "./claude";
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
  const { model, maxTokens, effort } = settings;
  const response = await withClaude(apiKey, settings, (client) =>
    client.messages.parse({
      model,
      max_tokens: maxTokens,
      system: instructions,
      messages: [{ role: "user", content }],
      output_config: { format: zodOutputFormat(schema), effort },
    }),
  );
  if (!response) return undefined;
  if (response.stop_reason === "end_turn")
    return response.parsed_output ?? undefined;
  console.warn("The model did not finish", response.stop_reason);
  return undefined;
}
