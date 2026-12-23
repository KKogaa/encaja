import "server-only";
import { z } from "zod";

const count = z.coerce.number().int().positive();

const environment = z.object({
  AI_READ_MODEL: z.string().default("claude-haiku-5-5"),
  AI_READ_TIMEOUT_MS: count.catch(15_000),
  AI_READ_MAX_RETRIES: z.coerce.number().int().min(0).catch(1),
  AI_READ_MAX_TOKENS: count.catch(4096),
  AI_READ_MAX_TEXT_LENGTH: count.catch(600),
  AI_READ_MAX_LISTING_LENGTH: count.catch(6000),
});

export function readingConfig() {
  const set = Object.entries(process.env).filter(([, value]) => value);
  const env = environment.parse(Object.fromEntries(set));
  return {
    model: env.AI_READ_MODEL,
    timeoutMs: env.AI_READ_TIMEOUT_MS,
    maxRetries: env.AI_READ_MAX_RETRIES,
    maxTokens: env.AI_READ_MAX_TOKENS,
    maxTextLength: env.AI_READ_MAX_TEXT_LENGTH,
    maxListingLength: env.AI_READ_MAX_LISTING_LENGTH,
  };
}
