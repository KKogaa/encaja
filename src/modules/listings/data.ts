import "server-only";
import { getDb } from "@/server/db";
import { correctFacts } from "./correct-facts";
import {
  listingSchema,
  type Correction,
  type Listing,
  type SavedListing,
} from "./schema";

type Row = {
  facts: unknown;
  providedByRenter: string[];
  source: string;
  permission: string;
  sourceUrl: string | null;
};

function toListing(row: Row): Listing {
  const { facts, providedByRenter, source, permission, sourceUrl } = row;
  return listingSchema.parse({
    facts,
    providedByRenter,
    source: { kind: source, permission, url: sourceUrl },
  });
}

export async function getOwnListings(ownerId: string): Promise<SavedListing[]> {
  const rows = await getDb().listing.findMany({
    where: { ownerId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  return rows.map((row) => ({ id: row.id, ...toListing(row) }));
}

/** False when the owner has no listing with that id. */
export async function correctOwnListing(
  ownerId: string,
  { id, facts }: Correction,
): Promise<boolean> {
  const row = await getDb().listing.findFirst({ where: { id, ownerId } });
  if (!row) return false;
  const corrected = listingSchema.parse(correctFacts(toListing(row), facts));
  await getDb().listing.updateMany({
    where: { id, ownerId },
    data: {
      facts: corrected.facts,
      providedByRenter: corrected.providedByRenter,
    },
  });
  return true;
}

export async function saveListings(
  ownerId: string,
  listings: Listing[],
): Promise<void> {
  await getDb().listing.createMany({
    data: listings.map(({ facts, providedByRenter, source }) => ({
      ownerId,
      facts,
      providedByRenter,
      source: source.kind,
      permission: source.permission,
      sourceUrl: source.url,
    })),
  });
}
