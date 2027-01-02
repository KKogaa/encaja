import "server-only";
import { LibsqlError } from "@libsql/client";
import { z } from "zod";
import { extractoConfig } from "./config";
import { loggableKind, readView } from "./read-view";

const codeRow = z.object({
  code: z.string().min(1),
  current_code: z.string().min(1),
});

export type CurrentCodes =
  { status: "read"; current: Map<string, string> } | { status: "unavailable" };

const noOldCodes: CurrentCodes = { status: "read", current: new Map() };

function isMissingView(error: unknown): boolean {
  return (
    error instanceof LibsqlError &&
    /\bno such table: (?:main\.)?encaja_home_codes_v1\b/.test(error.message)
  );
}

export async function readCurrentCodes(
  codes: string[],
  timeoutMs?: number,
): Promise<CurrentCodes> {
  if (!codes.length) return noOldCodes;
  try {
    const config = extractoConfig();
    if (!config) return noOldCodes;
    const rows = await readView(
      { ...config, timeoutMs: timeoutMs ?? config.timeoutMs },
      {
        sql: "SELECT code, current_code FROM encaja_home_codes_v1 WHERE code IN (SELECT value FROM json_each(?))",
        args: [JSON.stringify(codes)],
      },
    );
    const current = z
      .array(codeRow)
      .parse(rows)
      .map((row) => [row.code, row.current_code] as const);
    return { status: "read", current: new Map(current) };
  } catch (error) {
    if (isMissingView(error)) return noOldCodes;
    console.error(`Extracto home codes unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
}
