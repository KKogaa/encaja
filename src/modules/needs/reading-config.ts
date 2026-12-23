import "server-only";
import { z } from "zod";

const count = z.coerce.number().int().positive();

const environment = z.object({
  AI_READ_MODEL: z.string().default("claude-haiku-5-5"),
  AI_READ_TIMEOUT_MS: count.default(15_000),
  AI_READ_MAX_RETRIES: z.coerce.number().int().min(0).default(1),
  AI_READ_MAX_TOKENS: count.default(4096),
  AI_READ_MAX_TEXT_LENGTH: count.default(600),
});

/** Limits of reading a description; an empty variable counts as unset. */
export function readingConfig() {
  const set = Object.entries(process.env).filter(([, value]) => value);
  const env = environment.parse(Object.fromEntries(set));
  return {
    model: env.AI_READ_MODEL,
    timeoutMs: env.AI_READ_TIMEOUT_MS,
    maxRetries: env.AI_READ_MAX_RETRIES,
    maxTokens: env.AI_READ_MAX_TOKENS,
    maxTextLength: env.AI_READ_MAX_TEXT_LENGTH,
  };
}
