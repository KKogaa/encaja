import "server-only";
import { getDb } from "@/server/db";
import { correctFacts } from "./correct-facts";
import {
  listingSchema,
  type Correction,
  type Listing,
  type ListingToSave,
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

export async function correctOwnListing(
  ownerId: string,
  { id, before, facts }: Correction,
): Promise<"saved" | "changed" | "missing"> {
  const row = await getDb().listing.findFirst({ where: { id, ownerId } });
  if (!row) return "missing";
  const current = toListing(row);
  if (JSON.stringify(current.facts) !== JSON.stringify(before))
    return "changed";
  const corrected = listingSchema.parse(correctFacts(current, facts));
  const { count } = await getDb().listing.updateMany({
    where: { id, ownerId, facts: { equals: current.facts } },
    data: {
      facts: corrected.facts,
      providedByRenter: corrected.providedByRenter,
    },
  });
  return count ? "saved" : "changed";
}

export async function saveListings(
  ownerId: string,
  listings: ListingToSave[],
): Promise<void> {
  const db = getDb();
  await db.$transaction(
    listings.map(({ facts, providedByRenter, source, visit }) =>
      db.listing.create({
        data: {
          ownerId,
          facts,
          providedByRenter,
          source: source.kind,
          permission: source.permission,
          sourceUrl: source.url,
          visit: visit && { create: { ownerId, ...visit } },
        },
      }),
    ),
  );
}
