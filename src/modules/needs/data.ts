import "server-only";
import { getDb } from "@/server/db";
import { searchNeedsSchema, type SearchNeeds } from "./schema";
import type { StoredNeeds } from "./storage";

function parseNeeds(value: unknown): StoredNeeds {
  const parsed = searchNeedsSchema.safeParse(value);
  return parsed.success
    ? { status: "saved", needs: parsed.data }
    : { status: "unreadable" };
}

async function withPlaceName(stored: StoredNeeds): Promise<StoredNeeds> {
  if (stored.status !== "saved" || !stored.needs.near) return stored;
  const { near } = stored.needs;
  const { placeById } = await import("@/modules/places/data");
  const place = placeById(near.place);
  if (!place) return { status: "unreadable" };
  return {
    status: "saved",
    needs: { ...stored.needs, near: { ...near, name: place.name } },
  };
}

export async function getOwnNeeds(ownerId: string): Promise<StoredNeeds> {
  const search = await getDb().search.findUnique({ where: { ownerId } });
  return search ? withPlaceName(parseNeeds(search.needs)) : { status: "empty" };
}

/** Someone else's search is indistinguishable from a missing one. */
export function findSearch(id: string, ownerId: string) {
  return getDb().search.findUnique({
    where: { id, ownerId },
    select: { id: true, needs: true },
  });
}

export async function saveSearch(
  ownerId: string,
  needs: SearchNeeds,
): Promise<void> {
  await getDb().search.upsert({
    where: { ownerId },
    create: { ownerId, needs },
    update: { needs },
  });
}
