import "server-only";
import { createClient, LibsqlError, type InStatement } from "@libsql/client";
import type { ZodType } from "zod";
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

export function parseRows<Row>(
  view: string,
  rows: Record<string, unknown>[],
  schema: ZodType<Row>,
): { homes: Row[]; invalidCodes: string[] } {
  const homes: Row[] = [];
  const invalidCodes: string[] = [];
  for (const row of rows) {
    const parsed = schema.safeParse(row);
    if (parsed.success) {
      homes.push(parsed.data);
      continue;
    }
    const code = typeof row.code === "string" ? row.code.trim() : "";
    if (code) invalidCodes.push(code);
  }
  const leftOut = rows.length - homes.length;
  if (leftOut > 0) console.warn(`Extracto ${view} left out: ${leftOut}`);
  return { homes, invalidCodes };
}

export function withCodes(sql: string, codes?: string[]): InStatement {
  if (!codes) return sql;
  return {
    sql: `${sql} WHERE code IN (SELECT value FROM json_each(?))`,
    args: [JSON.stringify(codes)],
  };
}

export function loggableKind(error: unknown): string {
  if (error instanceof LibsqlError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}
