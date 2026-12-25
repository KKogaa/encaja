import "server-only";
import { factsSchema } from "@/modules/listings/schema";
import { getDb } from "@/server/db";
import { inWriteTransaction } from "@/server/write-transaction";
import {
  todayInLima,
  type ImportedListing,
  type SharedListing,
  type SourceRecord,
} from "./schema";

function activeSource() {
  return {
    withdrawnAt: null,
    OR: [{ expiresOn: null }, { expiresOn: { gte: new Date(todayInLima()) } }],
  };
}

export async function recordSource({
  id,
  grantedOn,
  expiresOn,
  ...source
}: SourceRecord): Promise<"recorded" | "exists"> {
  return inWriteTransaction(async (db) => {
    if (await db.listingSource.findUnique({ where: { id } })) return "exists";
    await db.listingSource.create({
      data: {
        ...source,
        id,
        grantedOn: new Date(grantedOn),
        expiresOn: expiresOn && new Date(expiresOn),
      },
    });
    return "recorded";
  });
}

export async function getPermission(
  id: string,
): Promise<"none" | "active" | "ended"> {
  const { listingSource } = getDb();
  if (await listingSource.count({ where: { id, ...activeSource() } }))
    return "active";
  return (await listingSource.count({ where: { id } })) ? "ended" : "none";
}

export async function setExpiry(
  id: string,
  expiresOn: string,
): Promise<"set" | "none" | "ended"> {
  const { count } = await getDb().listingSource.updateMany({
    where: { id, ...activeSource() },
    data: { expiresOn: new Date(expiresOn) },
  });
  if (count) return "set";
  return (await getPermission(id)) === "none" ? "none" : "ended";
}

export async function withdrawSource(
  id: string,
): Promise<"withdrawn" | "already_withdrawn" | "none"> {
  const { count } = await getDb().listingSource.updateMany({
    where: { id, withdrawnAt: null },
    data: { withdrawnAt: new Date() },
  });
  if (count) return "withdrawn";
  return (await getPermission(id)) === "none" ? "none" : "already_withdrawn";
}

export async function saveSharedListings(
  sourceId: string,
  listings: ImportedListing[],
): Promise<void> {
  const importedAt = new Date();
  const codes = listings.map(({ code }) => code);
  const data = listings.map(({ code, facts, url }) => ({
    sourceId,
    code,
    facts,
    sourceUrl: url,
    importedAt,
  }));
  await inWriteTransaction(async (db) => {
    await db.sharedListing.deleteMany({
      where: { sourceId, code: { in: codes } },
    });
    await db.sharedListing.createMany({ data });
  });
}

export async function getActiveSharedListings(
  sourceId?: string,
): Promise<SharedListing[]> {
  const rows = await getDb().sharedListing.findMany({
    where: { sourceId, source: activeSource() },
    include: { source: true },
    orderBy: [{ sourceId: "asc" }, { code: "asc" }],
  });
  return rows.map(
    ({ sourceId, code, facts, sourceUrl, importedAt, source }) => ({
      sourceId,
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
    }),
  );
}
