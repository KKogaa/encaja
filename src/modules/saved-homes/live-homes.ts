import "server-only";
import { listDistricts } from "@/modules/districts/data";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { advertsFor } from "@/modules/shortlist/home-adverts";
import { extrasFor, projectsWithPhotos } from "@/modules/shortlist/home-photos";
import { readPublished } from "./published";
import {
  districtNameBySlug,
  normalizeKind,
  priceWhenSaved,
  slugForDistrict,
  summaryOf,
  type LiveHome,
  type SavedHomeRow,
  type SavedHomeView,
} from "./schema";

type GroupedRow = Omit<SavedHomeRow, "homeId"> & {
  id: string;
  storedIds: string[];
  earliestId: string;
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
    const earliest = isEarliest ? { ...row, earliestId: row.homeId } : current;
    groups.set(id, { ...earliest, id, storedIds });
  }
  return [...groups.values()].toSorted(
    (a, b) =>
      b.savedAt.getTime() - a.savedAt.getTime() || a.id.localeCompare(b.id),
  );
}

async function withExtras(
  live: Map<string, LiveHome>,
): Promise<(id: string, item: LiveHome) => LiveHome> {
  const items = [...live.values()];
  const rentals = items.flatMap((item) =>
    item.kind === "home" || item.kind === "room" ? [item.home] : [],
  );
  const sales = items.flatMap((item) =>
    item.kind === "sale" ? [item.home] : [],
  );
  const projects = items.flatMap((item) =>
    item.kind === "project" ? [{ project: item.home }] : [],
  );
  const [addExtras, addAdverts, withPhotos] = await Promise.all([
    extrasFor(rentals),
    sales.length > 0 ? advertsFor(sales) : undefined,
    projects.length > 0 ? projectsWithPhotos(projects) : [],
  ]);
  const photographed = new Map(
    withPhotos.map(({ project }) => [project.id, project]),
  );
  return (id, item) => {
    if (item.kind === "sale")
      return {
        kind: item.kind,
        home: addAdverts?.(item.home) ?? item.home,
      };
    if (item.kind === "project")
      return { kind: item.kind, home: photographed.get(id) ?? item.home };
    return { kind: item.kind, home: addExtras(item.home) };
  };
}

export async function readLiveSavedHomes(
  rows: SavedHomeRow[],
): Promise<SavedHomeView[]> {
  if (rows.length === 0) return [];
  const codes = await currentIds(rows.map(({ homeId }) => homeId));
  const resolve =
    codes.status === "read" ? codes.currentId : (id: string) => id;
  const grouped = groupByCurrentId(rows, resolve);
  const districts = await listDistricts();
  const { live, notLoaded } = await readPublished(
    grouped.map(({ id }) => id),
    districts,
  );
  const complete = await withExtras(live);

  return grouped.map((entry): SavedHomeView => {
    const savedAt = entry.savedAt.toISOString();
    const found = live.get(entry.id);
    if (found) {
      const { district, price } = summaryOf(found);
      const isSameCode = entry.earliestId === entry.id;
      return {
        ...complete(entry.id, found),
        status: "live",
        id: entry.id,
        storedIds: entry.storedIds,
        savedAt,
        districtSlug: slugForDistrict(district, districts),
        priceWhenSaved: isSameCode ? priceWhenSaved(entry, price) : undefined,
      };
    }
    const isNotLoaded =
      notLoaded.has(entry.id) ||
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
