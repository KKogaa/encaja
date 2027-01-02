import "server-only";
import { listDistricts } from "@/modules/districts/data";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { getSharedHomesByIds } from "@/modules/shared-listings/data";
import { extrasFor } from "@/modules/shortlist/home-photos";
import { sharedHome } from "@/modules/shortlist/shared-home";
import {
  districtNameBySlug,
  kindOfFacts,
  normalizeKind,
  slugForDistrict,
  type SavedHomeRow,
  type SavedHomeView,
} from "./schema";

type GroupedRow = {
  id: string;
  storedIds: string[];
  kind: string;
  district: string | null;
  savedAt: Date;
};

export function groupByCurrentId(
  rows: SavedHomeRow[],
  resolve: (id: string) => string,
): GroupedRow[] {
  const groups = new Map<string, GroupedRow>();
  for (const row of rows) {
    const id = resolve(row.homeId);
    const current = groups.get(id);
    const storedIds = [...(current?.storedIds ?? []), row.homeId];
    const isEarliest = !current || row.savedAt < current.savedAt;
    const { kind, district, savedAt } = isEarliest ? row : current;
    groups.set(id, { id, storedIds, kind, district, savedAt });
  }
  return [...groups.values()].toSorted(
    (a, b) =>
      b.savedAt.getTime() - a.savedAt.getTime() || a.id.localeCompare(b.id),
  );
}

export async function readLiveSavedHomes(
  rows: SavedHomeRow[],
): Promise<SavedHomeView[]> {
  if (rows.length === 0) return [];
  const codes = await currentIds(rows.map(({ homeId }) => homeId));
  const resolve =
    codes.status === "read" ? codes.currentId : (id: string) => id;
  const grouped = groupByCurrentId(rows, resolve);
  const [read, districts] = await Promise.all([
    getSharedHomesByIds({
      use: "free",
      ids: grouped.map(({ id }) => id),
    }),
    listDistricts(),
  ]);
  const liveById = new Map(
    read.listings.map((listing) => [
      `${listing.sourceId}/${listing.code}`,
      sharedHome(listing),
    ]),
  );
  const addExtras = await extrasFor([...liveById.values()]);
  const unavailable = new Set(read.unavailableIds);
  const invalid = new Set(read.invalidIds);

  return grouped.map((entry): SavedHomeView => {
    const savedAt = entry.savedAt.toISOString();
    const live = liveById.get(entry.id);
    if (live) {
      return {
        status: "live",
        id: entry.id,
        storedIds: entry.storedIds,
        savedAt,
        kind: kindOfFacts(live.facts),
        districtSlug: slugForDistrict(live.facts.district, districts),
        home: addExtras(live),
      };
    }
    const isNotLoaded =
      unavailable.has(entry.id) ||
      invalid.has(entry.id) ||
      (codes.status === "unavailable" && isExtractoId(entry.id));
    return {
      status: isNotLoaded ? "not_loaded" : "gone",
      id: entry.id,
      storedIds: entry.storedIds,
      savedAt,
      kind: normalizeKind(entry.kind),
      districtSlug: entry.district,
      districtName: districtNameBySlug(entry.district, districts),
    };
  });
}
