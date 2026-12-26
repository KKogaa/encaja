import "server-only";
import { createClient, LibsqlError } from "@libsql/client";
import { extractoConfig } from "./config";
import { extractoHomeSchema, viewColumns, type ExtractoHome } from "./schema";

const query = `SELECT ${viewColumns.join(", ")} FROM encaja_homes_v1`;

export type ExtractoHomes =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoHome[] };

async function readView({
  url,
  authToken,
  timeoutMs,
}: NonNullable<ReturnType<typeof extractoConfig>>) {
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

function loggableKind(error: unknown): string {
  if (error instanceof LibsqlError) return error.code;
  return error instanceof Error ? error.name : "unknown";
}

export async function readExtractoHomes(): Promise<ExtractoHomes> {
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readView(config);
    const parsed = rows.map((row) => extractoHomeSchema.safeParse(row));
    const homes = parsed.flatMap((row) => (row.success ? [row.data] : []));
    const leftOut = rows.length - homes.length;
    if (leftOut > 0) console.warn(`Extracto rows left out: ${leftOut}`);
    return { status: "read", homes };
  } catch (error) {
    console.error(`Extracto homes unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
