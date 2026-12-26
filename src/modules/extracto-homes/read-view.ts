import "server-only";
import { createClient, LibsqlError, type InStatement } from "@libsql/client";
import type { extractoConfig } from "./config";

type Connection = NonNullable<ReturnType<typeof extractoConfig>>;

export async function readView(
  { url, authToken, timeoutMs }: Connection,
  query: InStatement,
) {
  const client = createClient({ url, authToken });
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    const tooSlow = Object.assign(new Error("Too slow"), {
      name: "TimeoutError",
    });
    timer = setTimeout(() => reject(tooSlow), timeoutMs);
  });
  try {
    const { rows } = await Promise.race([client.execute(query), deadline]);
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
