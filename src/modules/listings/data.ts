import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { getDb } from "@/server/db";
import { correctFacts } from "./correct-facts";
import { mergeListings } from "./duplicates";
import {
  listingSchema,
  type Correction,
  type Listing,
  type ListingToSave,
  type Merge,
  type SavedListing,
} from "./schema";

type Row = {
  facts: unknown;
  providedByRenter: unknown;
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

type Outcome = "saved" | "changed" | "missing";

async function replaceOwnListing(
  ownerId: string,
  id: string,
  isUnchanged: (current: Listing) => boolean,
  replacement: (current: Listing) => Listing,
): Promise<Outcome> {
  const row = await getDb().listing.findFirst({ where: { id, ownerId } });
  if (!row) return "missing";
  const current = toListing(row);
  if (!isUnchanged(current)) return "changed";
  const next = listingSchema.parse(replacement(current));
  const { count } = await getDb().listing.updateMany({
    where: {
      id,
      ownerId,
      facts: { equals: row.facts as Prisma.InputJsonObject },
      providedByRenter: { equals: row.providedByRenter as string[] },
      sourceUrl: current.source.url,
    },
    data: {
      facts: next.facts,
      providedByRenter: next.providedByRenter,
      sourceUrl: next.source.url,
    },
  });
  return count ? "saved" : "changed";
}

export async function correctOwnListing(
  ownerId: string,
  { id, before, facts }: Correction,
): Promise<Outcome> {
  return replaceOwnListing(
    ownerId,
    id,
    (current) => JSON.stringify(current.facts) === JSON.stringify(before),
    (current) => correctFacts(current, facts),
  );
}

export async function mergeOwnListing(
  ownerId: string,
  { id, before, added }: Merge,
): Promise<Outcome> {
  return replaceOwnListing(
    ownerId,
    id,
    (current) => JSON.stringify(current) === JSON.stringify(before),
    (current) => mergeListings(current, added),
  );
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
