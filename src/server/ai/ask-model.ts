import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { z } from "zod";
import { readingConfig } from "./reading-config";
import { redactContacts } from "./redact";

export async function askModel<Schema extends z.ZodType>({
  instructions,
  message,
  schema,
}: {
  instructions: string;
  message: string;
  schema: Schema;
}): Promise<z.infer<Schema> | undefined> {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) return undefined;
  try {
    const { model, timeoutMs, maxRetries, maxTokens } = readingConfig();
    const client = new Anthropic({ apiKey, timeout: timeoutMs, maxRetries });
    const response = await client.messages.parse({
      model,
      max_tokens: maxTokens,
      system: instructions,
      messages: [{ role: "user", content: redactContacts(message) }],
      output_config: { format: zodOutputFormat(schema) },
    });
    if (response.stop_reason === "end_turn")
      return response.parsed_output ?? undefined;
    console.warn("The model did not finish reading", response.stop_reason);
  } catch (error) {
    if (!(error instanceof Anthropic.AnthropicError)) throw error;
    // The error's message can quote the answer, so only its type is logged.
    const status = error instanceof Anthropic.APIError ? error.status : "";
    console.warn("The model cannot read", error.constructor.name, status);
  }
  return undefined;
}
