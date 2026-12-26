import "server-only";
import { z } from "zod";

const setting = z
  .string()
  .optional()
  .transform((value) => value || null);

const environment = z.object({
  EXTRACTO_DATABASE_URL: setting,
  EXTRACTO_DATABASE_TOKEN: setting,
  EXTRACTO_TIMEOUT_MS: z.coerce.number().int().positive().catch(5_000),
});

export function extractoConfig() {
  const env = environment.parse(process.env);
  const url = env.EXTRACTO_DATABASE_URL;
  const authToken = env.EXTRACTO_DATABASE_TOKEN;
  if (url && authToken)
    return { url, authToken, timeoutMs: env.EXTRACTO_TIMEOUT_MS };
  if (!url && !authToken) return null;
  const missing = url ? "EXTRACTO_DATABASE_TOKEN" : "EXTRACTO_DATABASE_URL";
  throw new Error(`${missing} is not set`);
}
