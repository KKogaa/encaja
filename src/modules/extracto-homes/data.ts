import "server-only";
import { extractoConfig } from "./config";
import { loggableKind, readView } from "./read-view";
import { extractoHomeSchema, viewColumns, type ExtractoHome } from "./schema";

const query = `SELECT ${viewColumns.join(", ")} FROM encaja_homes_v1`;

export type ExtractoHomes =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoHome[] };

export async function readExtractoHomes(): Promise<ExtractoHomes> {
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readView(config, query);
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
