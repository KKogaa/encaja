import "server-only";
import { listDistricts } from "@/modules/districts/data";
import { districtFinder } from "@/modules/districts/find-district";
import { findSource, saveSharedListings } from "./data";
import { readRows, type Rows } from "./read-rows";

export type Import = Rows | { status: "no_permission" };

export async function importFile(
  sourceId: string,
  text: string,
): Promise<Import> {
  if (!(await findSource(sourceId))) return { status: "no_permission" };
  const findDistrict = districtFinder(await listDistricts());
  const rows = readRows(text, (name) => findDistrict(name)?.name ?? name);
  if (rows.status === "read") await saveSharedListings(sourceId, rows.listings);
  return rows;
}
