import "server-only";
import { z } from "zod";
import type { ModelSettings } from "./ask-model";

const count = z.coerce.number().int().positive();

const environment = z.object({
  AI_EXPLAIN_MODEL: z.string().default("claude-sonnet-5-6"),
  AI_EXPLAIN_EFFORT: z.enum(["low", "medium", "high"]).catch("low"),
  AI_EXPLAIN_TIMEOUT_MS: count.catch(10_000),
  AI_EXPLAIN_MAX_RETRIES: z.coerce.number().int().min(0).catch(0),
  AI_EXPLAIN_MAX_TOKENS: count.catch(4096),
});

export function explainConfig(): ModelSettings {
  const set = Object.entries(process.env).filter(([, value]) => value);
  const env = environment.parse(Object.fromEntries(set));
  return {
    model: env.AI_EXPLAIN_MODEL,
    effort: env.AI_EXPLAIN_EFFORT,
    timeoutMs: env.AI_EXPLAIN_TIMEOUT_MS,
    maxRetries: env.AI_EXPLAIN_MAX_RETRIES,
    maxTokens: env.AI_EXPLAIN_MAX_TOKENS,
  };
}
