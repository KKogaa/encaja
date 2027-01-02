import "server-only";
import { LibsqlError } from "@libsql/client";
import { extractoConfig } from "./config";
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

const equipmentColumns: readonly string[] = ["fridge", "washing_machine"];
const missingEquipmentColumn = new RegExp(
  `\\bno such column:\\s*(?:["'\`]?[a-z0-9_]+["'\`]?\\.)?["'\`]?(?:${equipmentColumns.join("|")})["'\`]?\\b`,
  "i",
);

function selectFrom(table: string, columns: readonly string[]) {
  return `SELECT ${columns.join(", ")} FROM ${table}`;
}

function isMissingEquipmentColumn(error: unknown): boolean {
  return (
    error instanceof LibsqlError && missingEquipmentColumn.test(error.message)
  );
}

const views = {
  homes: {
    query: selectFrom("encaja_homes_v1", homeColumns),
    withoutEquipment: selectFrom(
      "encaja_homes_v1",
      homeColumns.filter((column) => !equipmentColumns.includes(column)),
    ),
    schema: extractoHomeSchema,
  },
  rooms: {
    query: selectFrom("encaja_rooms_v1", roomColumns),
    withoutEquipment: selectFrom(
      "encaja_rooms_v1",
      roomColumns.filter((column) => !equipmentColumns.includes(column)),
    ),
    schema: extractoRoomSchema,
  },
};

export type ExtractoHomes =
  | { status: "not-connected" }
  | { status: "unavailable" }
  | { status: "read"; homes: ExtractoHome[]; invalidCodes?: string[] };

function withCodes(sql: string, codes?: string[]) {
  if (!codes) return sql;
  return {
    sql: `${sql} WHERE code IN (SELECT value FROM json_each(?))`,
    args: [JSON.stringify(codes)],
  };
}

async function readFrom(
  view: keyof typeof views,
  codes?: string[],
): Promise<ExtractoHomes> {
  if (codes && codes.length === 0)
    return { status: "read", homes: [], invalidCodes: [] };
  const { query, withoutEquipment, schema } = views[view];
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  let missingEquipment = false;
  try {
    const rows = await readView(config, withCodes(query, codes), (error) => {
      if (!isMissingEquipmentColumn(error)) return null;
      missingEquipment = true;
      console.warn(
        `Extracto ${view} missing columns: ${equipmentColumns.join(", ")}`,
      );
      return withCodes(withoutEquipment, codes);
    });
    const homes: ExtractoHome[] = [];
    const invalidCodes: string[] = [];
    for (const row of rows) {
      const parsed = schema.safeParse(
        missingEquipment
          ? { ...row, fridge: null, washing_machine: null }
          : row,
      );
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

const salesQuery = selectFrom("encaja_sales_v1", saleColumns);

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
    const rows = await readView(config, salesQuery);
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
