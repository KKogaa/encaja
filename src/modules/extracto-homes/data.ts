import "server-only";
import { LibsqlError } from "@libsql/client";
import { extractoConfig, positionRules } from "./config";
import { loggableKind, readView } from "./read-view";
import {
  extractoHomeSchema,
  extractoRoomSchema,
  extractoSaleSchema,
  homeColumns,
  roomColumns,
  saleColumns,
  type ExtractoHome,
  type ExtractoSale,
} from "./schema";

type Connection = NonNullable<ReturnType<typeof extractoConfig>>;

// Columns a view of the running extracto may not have yet.
function optionalColumns(columns: string[]) {
  const missing = new RegExp(
    `\\bno such column:\\s*(?:["'\`]?[a-z0-9_]+["'\`]?\\.)?["'\`]?(?:${columns.join("|")})["'\`]?\\b`,
    "i",
  );
  return {
    columns,
    isNamedBy: (error: unknown) =>
      error instanceof LibsqlError && missing.test(error.message),
  };
}

const equipment = optionalColumns(["fridge", "washing_machine"]);
const position = optionalColumns([
  "latitude",
  "longitude",
  "location_approximate",
]);

// Remembered so that a search doesn't fail a read each time before extracto has them.
const positionMissingUntil = new Map<string, number>();

function withCodes(sql: string, codes?: string[]) {
  if (!codes) return sql;
  return {
    sql: `${sql} WHERE code IN (SELECT value FROM json_each(?))`,
    args: [JSON.stringify(codes)],
  };
}

async function readColumns(
  config: Connection,
  name: "homes" | "rooms" | "sales",
  columns: readonly string[],
  codes?: string[],
) {
  const view = `encaja_${name}_v1`;
  const key = `${config.url} ${view}`;
  const until = positionMissingUntil.get(key) ?? 0;
  const absent = new Set(Date.now() < until ? position.columns : []);
  const query = () => {
    const present = columns.filter((column) => !absent.has(column));
    return withCodes(`SELECT ${present.join(", ")} FROM ${view}`, codes);
  };
  const rows = await readView(config, query(), (error) => {
    const group = [equipment, position].find(
      (group) =>
        group.isNamedBy(error) && !group.columns.some((c) => absent.has(c)),
    );
    if (!group) return null;
    group.columns.forEach((column) => absent.add(column));
    if (group === position)
      positionMissingUntil.set(
        key,
        Date.now() + positionRules.recheckColumnsMs,
      );
    console.warn(
      `Extracto ${name} missing columns: ${group.columns.join(", ")}`,
    );
    return query();
  });
  const unread = Object.fromEntries(
    [...absent].map((column) => [column, null]),
  );
  return rows.map((row) => ({ ...row, ...unread }));
}

const views = {
  homes: {
    columns: homeColumns,
    schema: extractoHomeSchema,
  },
  rooms: {
    columns: roomColumns,
    schema: extractoRoomSchema,
  },
};

export type ExtractoHomes =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoHome[]; invalidCodes?: string[] };

async function readFrom(
  view: keyof typeof views,
  codes?: string[],
): Promise<ExtractoHomes> {
  if (codes && codes.length === 0)
    return { status: "read", homes: [], invalidCodes: [] };
  const { columns, schema } = views[view];
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readColumns(config, view, columns, codes);
    const homes: ExtractoHome[] = [];
    const invalidCodes: string[] = [];
    for (const row of rows) {
      const parsed = schema.safeParse(row);
      if (parsed.success) {
        homes.push(parsed.data);
        continue;
      }
      const rawCode = typeof row.code === "string" ? row.code.trim() : "";
      if (rawCode) invalidCodes.push(rawCode);
    }
    const leftOut = rows.length - homes.length;
    if (leftOut > 0) console.warn(`Extracto ${view} left out: ${leftOut}`);
    return { status: "read", homes, invalidCodes };
  } catch (error) {
    console.error(`Extracto ${view} unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}

export type ExtractoSales =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoSale[] };

export function readExtractoHomes(codes?: string[]): Promise<ExtractoHomes> {
  return readFrom("homes", codes);
}

export function readExtractoRooms(codes?: string[]): Promise<ExtractoHomes> {
  return readFrom("rooms", codes);
}

export async function readExtractoSales(): Promise<ExtractoSales> {
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readColumns(config, "sales", saleColumns);
    const parsed = rows.map((row) => extractoSaleSchema.safeParse(row));
    const homes = parsed.flatMap((row) => (row.success ? [row.data] : []));
    const leftOut = rows.length - homes.length;
    if (leftOut > 0) console.warn(`Extracto sales left out: ${leftOut}`);
    return { status: "read", homes };
  } catch (error) {
    console.error(`Extracto sales unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
