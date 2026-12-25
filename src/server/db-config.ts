import "server-only";
import { z } from "zod";

const environment = z.object({
  DATABASE_TRANSACTION_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .positive()
    .catch(10_000),
});

export function dbConfig() {
  const env = environment.parse(process.env);
  return { transactionTimeoutMs: env.DATABASE_TRANSACTION_TIMEOUT_MS };
}
