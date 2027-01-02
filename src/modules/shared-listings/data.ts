import "server-only";
import type { ListingSource } from "@/generated/prisma/client";
import { listDistricts } from "@/modules/districts/data";
import { officialNamer } from "@/modules/districts/find-district";
import { photoHosts } from "@/modules/extracto-homes/config";
import {
  readExtractoHomes,
  readExtractoRooms,
} from "@/modules/extracto-homes/data";
import {
  readHomePhotos,
  readProjectPhotos,
  type HomePhotos,
} from "@/modules/extracto-homes/photos";
import { loggableKind } from "@/modules/extracto-homes/read-view";
import { factsSchema } from "@/modules/listings/schema";
import { getDb } from "@/server/db";
import { inWriteTransaction } from "@/server/write-transaction";
import { activeSource, allowedFor } from "./permission";
import {
  extractoProjectsSourceId,
  extractoSalesSourceId,
  extractoSourceId,
  type ImportedListing,
  type SharedListing,
  type SharedListings,
  type SharedUse,
  type SourceRecord,
} from "./schema";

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

async function changeActive(
  id: string,
  data: Partial<ListingSource>,
): Promise<"set" | "none" | "ended"> {
  const { count } = await getDb().listingSource.updateMany({
    where: { id, ...activeSource() },
    data,
  });
  if (count) return "set";
  return (await getPermission(id)) === "none" ? "none" : "ended";
}

export async function setExpiry(id: string, expiresOn: string) {
  return changeActive(id, { expiresOn: new Date(expiresOn) });
}

export async function setPhotos(id: string, allowPhotos: boolean) {
  return changeActive(id, { allowPhotos });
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

function describeSource(source: ListingSource): SharedListing["source"] {
  return {
    name: source.name,
    allows: {
      photos: source.allowPhotos,
      paidUse: source.allowPaidUse,
      assistant: source.allowAssistant,
    },
  };
}

async function storedListings(
  use: SharedUse,
  sourceId: string | undefined,
): Promise<SharedListing[]> {
  const rows = await getDb().sharedListing.findMany({
    where: {
      sourceId: sourceId ?? {
        notIn: [
          extractoSourceId,
          extractoSalesSourceId,
          extractoProjectsSourceId,
        ],
      },
      source: { ...activeSource(), ...allowedFor[use] },
    },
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
      lastSeenAt: null,
      source: describeSource(source),
    }),
  );
}

async function extractoListings(
  use: SharedUse,
  rooms: boolean,
): Promise<SharedListings> {
  const permission = await getDb().listingSource.findFirst({
    where: { id: extractoSourceId, ...activeSource(), ...allowedFor[use] },
  });
  if (!permission) return { listings: [], extractoUnavailable: false };
  const reads = await Promise.all([
    readExtractoHomes(),
    ...(rooms ? [readExtractoRooms()] : []),
  ]);
  const homes = reads.flatMap((read) =>
    read.status === "read" ? read.homes : [],
  );
  const officialName = officialNamer(await listDistricts());
  const source = describeSource(permission);
  const listings = homes.map(({ facts, ...home }) => ({
    ...home,
    sourceId: extractoSourceId,
    facts: {
      ...facts,
      district: facts.district && officialName(facts.district),
    },
    importedAt: null,
    source,
  }));
  return {
    listings,
    extractoUnavailable: reads.some(({ status }) => status === "unavailable"),
  };
}

async function permittedPhotos(
  sourceId: string,
  read: (hosts: string[]) => Promise<HomePhotos>,
): Promise<HomePhotos> {
  const hosts = photoHosts();
  if (!hosts.length) return { status: "off" };
  try {
    const allowed = await getDb().listingSource.count({
      where: { id: sourceId, allowPhotos: true, ...activeSource() },
    });
    if (!allowed) return { status: "off" };
  } catch (error) {
    console.error(`Photo permission unavailable: ${loggableKind(error)}`);
    return { status: "unavailable" };
  }
  return read(hosts);
}

export function getExtractoPhotos(codes: string[]) {
  return permittedPhotos(extractoSourceId, (hosts) =>
    readHomePhotos(codes, hosts),
  );
}

export function getExtractoProjectPhotos(codes: string[]) {
  return permittedPhotos(extractoProjectsSourceId, (hosts) =>
    readProjectPhotos(codes, hosts),
  );
}

export async function getActiveSharedListings({
  use,
  sourceId,
  rooms = false,
}: {
  use: SharedUse;
  sourceId?: string;
  rooms?: boolean;
}): Promise<SharedListings> {
  if (sourceId)
    return {
      listings: await storedListings(use, sourceId),
      extractoUnavailable: false,
    };
  const [stored, extracto] = await Promise.all([
    storedListings(use, undefined),
    extractoListings(use, rooms),
  ]);
  return { ...extracto, listings: [...stored, ...extracto.listings] };
}
