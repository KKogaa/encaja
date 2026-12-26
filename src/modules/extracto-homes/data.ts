import "server-only";
import { LibsqlError } from "@libsql/client";
import { extractoConfig } from "./config";
import { loggableKind, readView } from "./read-view";
import {
  extractoHomeSchema,
  extractoRoomSchema,
  homeColumns,
  roomColumns,
  type ExtractoHome,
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
  | { status: "read"; homes: ExtractoHome[] };

async function readFrom(view: keyof typeof views): Promise<ExtractoHomes> {
  const { query, withoutEquipment, schema } = views[view];
  const config = extractoConfig();
  if (!config) return { status: "not-connected" };
  let missingEquipment = false;
  try {
    const rows = await readView(config, query, (error) => {
      if (!isMissingEquipmentColumn(error)) return null;
      missingEquipment = true;
      console.warn(
        `Extracto ${view} missing columns: ${equipmentColumns.join(", ")}`,
      );
      return withoutEquipment;
    });
    const parsed = rows.map((row) =>
      schema.safeParse(
        missingEquipment
          ? { ...row, fridge: null, washing_machine: null }
          : row,
      ),
    );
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
