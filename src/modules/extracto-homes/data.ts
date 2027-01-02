import "server-only";
import { LibsqlError } from "@libsql/client";
import { extractoConfig, positionRules } from "./config";
import { loggableKind, parseRows, readView, withCodes } from "./read-view";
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
    return { status: "read", ...parseRows<ExtractoHome>(view, rows, schema) };
  } catch (error) {
    console.error(`Extracto ${view} unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}

export type ExtractoSales =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoSale[]; invalidCodes?: string[] };

export function readExtractoHomes(codes?: string[]): Promise<ExtractoHomes> {
  return readFrom("homes", codes);
}

export function readExtractoRooms(codes?: string[]): Promise<ExtractoHomes> {
  return readFrom("rooms", codes);
}

export async function readExtractoSales(
  codes?: string[],
): Promise<ExtractoSales> {
  if (codes && codes.length === 0) return { status: "read", homes: [] };
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  try {
    const rows = await readColumns(config, "sales", saleColumns, codes);
    const { homes, invalidCodes } = parseRows<ExtractoSale>(
      "sales",
      rows,
      extractoSaleSchema,
    );
    return {
      status: "read",
      homes,
      ...(invalidCodes.length > 0 && { invalidCodes }),
    };
  } catch (error) {
    console.error(`Extracto sales unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
