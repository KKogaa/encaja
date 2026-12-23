import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { districtFinder } from "@/modules/districts/find-district";
import { getPermission, saveSharedListings } from "./data";
import { readRows, type Rows } from "./read-rows";

export type Import =
  Rows | { status: "no_permission" } | { status: "permission_ended" };

export async function importFile(
  sourceId: string,
  text: string,
): Promise<Import> {
  const permission = await getPermission(sourceId);
  if (permission === "none") return { status: "no_permission" };
  if (permission === "ended") return { status: "permission_ended" };
  const findDistrict = districtFinder(await listDistricts());
  const rows = readRows(text, (name) => findDistrict(name)?.name ?? name);
  if (rows.status === "read") await saveSharedListings(sourceId, rows.listings);
  return rows;
}
