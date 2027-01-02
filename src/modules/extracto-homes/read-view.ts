import "server-only";
import { createClient, LibsqlError, type InStatement } from "@libsql/client";
import type { extractoConfig } from "./config";

type Connection = NonNullable<ReturnType<typeof extractoConfig>>;

export async function readView(
  { url, authToken, timeoutMs }: Connection,
  query: InStatement,
  fallback?: (error: unknown) => InStatement | null,
) {
  const client = createClient({ url, authToken });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    const tooSlow = Object.assign(new Error("Too slow"), {
      name: "TimeoutError",
    });
    timer = setTimeout(() => reject(tooSlow), timeoutMs);
  });
  const run = (statement: InStatement): ReturnType<typeof client.execute> =>
    Promise.race([client.execute(statement), deadline]).catch((error) => {
      const next = fallback?.(error);
      if (!next) throw error;
      return run(next);
    });
  try {
    const { rows } = await run(query);
    return rows;
  } finally {
    clearTimeout(timer);
    client.close();
  }
}

export function loggableKind(error: unknown): string {
  if (error instanceof LibsqlError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}
