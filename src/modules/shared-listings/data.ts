import "server-only";
import { factsSchema } from "@/modules/listings/schema";
import { getDb } from "@/server/db";
import type { ImportedListing, SharedListing, SourceRecord } from "./schema";

export async function recordSource({
  grantedOn,
  ...source
}: SourceRecord): Promise<"recorded" | "exists"> {
  const { count } = await getDb().listingSource.createMany({
    data: { ...source, grantedOn: new Date(grantedOn) },
    skipDuplicates: true,
  });
  return count ? "recorded" : "exists";
}

export function findSource(id: string) {
  return getDb().listingSource.findUnique({ where: { id } });
}

/** Adds new listings and updates those with a known code. It never removes any. */
export async function saveSharedListings(
  sourceId: string,
  listings: ImportedListing[],
): Promise<void> {
  const db = getDb();
  const importedAt = new Date();
  await db.$transaction(
    listings.map(({ code, facts, url }) => {
      const stated = { facts, sourceUrl: url, importedAt };
      return db.sharedListing.upsert({
        where: { sourceId_code: { sourceId, code } },
        create: { sourceId, code, ...stated },
        update: stated,
      });
    }),
  );
}

export async function getSharedListings(
  sourceId: string,
): Promise<SharedListing[]> {
  const rows = await getDb().sharedListing.findMany({
    where: { sourceId },
    include: { source: true },
    orderBy: { code: "asc" },
  });
  return rows.map(({ code, facts, sourceUrl, importedAt, source }) => ({
    code,
    facts: factsSchema.parse(facts),
    url: sourceUrl,
    importedAt,
    source: {
      name: source.name,
      allows: {
        photos: source.allowPhotos,
        paidUse: source.allowPaidUse,
        assistant: source.allowAssistant,
      },
    },
  }));
}
