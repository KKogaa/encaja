import "server-only";
import { getDb } from "@/server/db";
import { listingsSchema, type Listing } from "./schema";

export async function getOwnListings(ownerId: string): Promise<Listing[]> {
  const rows = await getDb().listing.findMany({
    where: { ownerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return listingsSchema.parse(
    rows.map(({ facts, source, permission, sourceUrl }) => ({
      facts,
      source: { kind: source, permission, url: sourceUrl },
    })),
  );
}

export async function saveListings(
  ownerId: string,
  listings: Listing[],
): Promise<void> {
  await getDb().listing.createMany({
    data: listings.map(({ facts, source }) => ({
      ownerId,
      facts,
      source: source.kind,
      permission: source.permission,
      sourceUrl: source.url,
    })),
  });
}
