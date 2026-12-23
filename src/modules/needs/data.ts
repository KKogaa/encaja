import "server-only";
import { getDb } from "@/server/db";
import { needsSchema, type Needs } from "./schema";
import type { StoredNeeds } from "./storage";

function parseNeeds(value: unknown): StoredNeeds {
  const parsed = needsSchema.safeParse(value);
  return parsed.success
    ? { status: "saved", needs: parsed.data }
    : { status: "unreadable" };
}

export async function getOwnNeeds(ownerId: string): Promise<StoredNeeds> {
  const search = await getDb().search.findUnique({ where: { ownerId } });
  return search ? parseNeeds(search.needs) : { status: "empty" };
}

/** Someone else's search is indistinguishable from a missing one. */
export function findSearch(id: string, ownerId: string) {
  return getDb().search.findUnique({
    where: { id, ownerId },
    select: { id: true, needs: true },
  });
}

export async function saveSearch(ownerId: string, needs: Needs): Promise<void> {
  await getDb().search.upsert({
    where: { ownerId },
    create: { ownerId, needs },
    update: { needs },
  });
}
