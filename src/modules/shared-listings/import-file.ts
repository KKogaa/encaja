import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { officialNamer } from "@/modules/districts/find-district";
import { getPermission, saveSharedListings } from "./data";
import { readRows, type Rows } from "./read-rows";
import {
  extractoProjectsSourceId,
  extractoSalesSourceId,
  extractoSourceId,
} from "./schema";

export type Import =
  | Rows
  | { status: "read_from_turso" }
  | { status: "no_permission" }
  | { status: "permission_ended" };

export async function importFile(
  sourceId: string,
  text: string,
): Promise<Import> {
  const readFromExtracto = [
    extractoSourceId,
    extractoSalesSourceId,
    extractoProjectsSourceId,
  ];
  if (readFromExtracto.includes(sourceId)) return { status: "read_from_turso" };
  const permission = await getPermission(sourceId);
  if (permission === "none") return { status: "no_permission" };
  if (permission === "ended") return { status: "permission_ended" };
  const rows = readRows(text, officialNamer(await listDistricts()));
  if (rows.status === "read") await saveSharedListings(sourceId, rows.listings);
  return rows;
}
