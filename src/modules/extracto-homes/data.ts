import "server-only";
import { extractoConfig } from "./config";
import { loggableKind, readView } from "./read-view";
import {
  extractoHomeSchema,
  extractoRoomSchema,
  homeColumns,
  roomColumns,
  type ExtractoHome,
} from "./schema";

const views = {
  homes: {
    query: `SELECT ${homeColumns.join(", ")} FROM encaja_homes_v1`,
    schema: extractoHomeSchema,
  },
  rooms: {
    query: `SELECT ${roomColumns.join(", ")} FROM encaja_rooms_v1`,
    schema: extractoRoomSchema,
  },
};

export type ExtractoHomes =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoHome[] };

async function readFrom(view: keyof typeof views): Promise<ExtractoHomes> {
  const { query, schema } = views[view];
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readView(config, query);
    const parsed = rows.map((row) => schema.safeParse(row));
    const homes = parsed.flatMap((row) => (row.success ? [row.data] : []));
    const leftOut = rows.length - homes.length;
    if (leftOut > 0) console.warn(`Extracto ${view} left out: ${leftOut}`);
    return { status: "read", homes };
  } catch (error) {
    console.error(`Extracto ${view} unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}

export function readExtractoHomes(): Promise<ExtractoHomes> {
  return readFrom("homes");
}

export function readExtractoRooms(): Promise<ExtractoHomes> {
  return readFrom("rooms");
}
