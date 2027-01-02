import "server-only";
import { readCurrentCodes } from "@/modules/extracto-homes/codes";
import { extractoSalesSourceId, extractoSourceId } from "./schema";

export type CurrentIds =
  | { status: "read"; currentId: (id: string) => string }
  | { status: "unavailable" };

const prefixes = [`${extractoSourceId}/`, `${extractoSalesSourceId}/`];

function prefixOf(id: string): string | undefined {
  return prefixes.find((prefix) => id.startsWith(prefix));
}

export function isExtractoId(id: string): boolean {
  return prefixOf(id) !== undefined;
}

export function codeOfId(id: string): string | undefined {
  const prefix = prefixOf(id);
  return prefix && id.slice(prefix.length);
}

export async function currentIds(ids: string[]): Promise<CurrentIds> {
  const codes = ids.flatMap((id) => codeOfId(id) ?? []);
  const found = await readCurrentCodes([...new Set(codes)]);
  if (found.status === "unavailable") return found;
  return {
    status: "read",
    currentId: (id) => {
      const prefix = prefixOf(id);
      const code = prefix && found.current.get(id.slice(prefix.length));
      return code ? `${prefix}${code}` : id;
    },
  };
}
