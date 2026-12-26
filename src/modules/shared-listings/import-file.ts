import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { districtFinder } from "@/modules/districts/find-district";
import { getPermission, saveSharedListings } from "./data";
import { readRows, type Rows } from "./read-rows";
import { extractoSourceId } from "./schema";

export type Import =
  | Rows
  | { status: "read_from_turso" }
  | { status: "no_permission" }
  | { status: "permission_ended" };

export async function importFile(
  sourceId: string,
  text: string,
): Promise<Import> {
  if (sourceId === extractoSourceId) return { status: "read_from_turso" };
  const permission = await getPermission(sourceId);
  if (permission === "none") return { status: "no_permission" };
  if (permission === "ended") return { status: "permission_ended" };
  const findDistrict = districtFinder(await listDistricts());
  const rows = readRows(text, (name) => findDistrict(name)?.name ?? name);
  if (rows.status === "read") await saveSharedListings(sourceId, rows.listings);
  return rows;
}
