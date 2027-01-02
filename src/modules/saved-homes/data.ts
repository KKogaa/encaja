import "server-only";
import { isAccountDeleted } from "@/modules/account/data";
import { listDistricts } from "@/modules/districts/data";
import type { District } from "@/modules/districts/schema";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { getSharedHomesByIds } from "@/modules/shared-listings/data";
import { getDb } from "@/server/db";
import { inWriteTransaction } from "@/server/write-transaction";
import { savedHomesConfig } from "./config";
import { readLiveSavedHomes } from "./live-homes";
import {
  kindOfFacts,
  slugForDistrict,
  type RemoveHomeResult,
  type SavedHomeKind,
  type SavedHomeView,
  type SaveHomeResult,
  type UndoRemoveInput,
  type UndoRemoveResult,
} from "./schema";

type SavedFields = {
  kind: SavedHomeKind;
  district: string | null;
  priceAmount: number | null;
  priceCurrency: string | null;
};

type SaveCandidate =
  | { status: "live"; targetId: string; fields: SavedFields }
  | { status: "gone" | "not_loaded"; targetId: string };

async function listOwnerHomeIds(ownerId: string): Promise<string[]> {
  const rows = await getDb().savedHome.findMany({
    where: { ownerId },
    select: { homeId: true },
  });
  return rows.map(({ homeId }) => homeId);
}

async function resolveWithExisting(ownerId: string, id: string) {
  const existingIds = await listOwnerHomeIds(ownerId);
  return currentIds([...existingIds, id]);
}

function validSlug(slug: string | null, districts: District[]): string | null {
  if (!slug) return null;
  return districts.some((district) => district.slug === slug) ? slug : null;
}

function pastOrNow(iso: string): Date {
  const parsed = new Date(iso);
  const now = new Date();
  return parsed.getTime() > now.getTime() ? now : parsed;
}

async function readCandidate(
  targetId: string,
  codesUnavailable: boolean,
  districts: District[],
): Promise<SaveCandidate> {
  const read = await getSharedHomesByIds({ use: "free", ids: [targetId] });
  const listing = read.listings.find(
    (item) => `${item.sourceId}/${item.code}` === targetId,
  );
  if (listing) {
    return {
      status: "live",
      targetId,
      fields: {
        kind: kindOfFacts(listing.facts),
        district: slugForDistrict(listing.facts.district, districts),
        priceAmount: listing.facts.rent?.amount ?? null,
        priceCurrency: listing.facts.rent?.currency ?? null,
      },
    };
  }
  const notLoaded =
    read.unavailableIds.includes(targetId) ||
    read.invalidIds.includes(targetId) ||
    (codesUnavailable && isExtractoId(targetId));
  return { status: notLoaded ? "not_loaded" : "gone", targetId };
}

async function insertIfAllowed(
  ownerId: string,
  targetId: string,
  fields: SavedFields,
  resolve: (id: string) => string,
  savedAt?: Date,
): Promise<"saved" | "full"> {
  const targetCurrent = resolve(targetId);
  return inWriteTransaction(async (db) => {
    if (await isAccountDeleted(db, ownerId)) {
      throw new Error("Account deleted");
    }
    const existing = await db.savedHome.findMany({
      where: { ownerId },
      select: { homeId: true },
    });
    const currentSet = new Set(existing.map(({ homeId }) => resolve(homeId)));
    if (
      existing.some(({ homeId }) => homeId === targetId) ||
      currentSet.has(targetCurrent)
    ) {
      return "saved";
    }
    if (currentSet.size >= savedHomesConfig.maxSaved) {
      return "full";
    }
    await db.savedHome.create({
      data: {
        ownerId,
        homeId: targetId,
        kind: fields.kind,
        district: fields.district,
        priceAmount: fields.priceAmount,
        priceCurrency: fields.priceCurrency,
        ...(savedAt && { savedAt }),
      },
    });
    return "saved";
  });
}

export async function getSavedHomeIds(ownerId: string): Promise<string[]> {
  const stored = await listOwnerHomeIds(ownerId);
  if (stored.length === 0) return [];
  const codes = await currentIds(stored);
  const resolve =
    codes.status === "read" ? codes.currentId : (id: string) => id;
  return [...new Set(stored.map(resolve))];
}

export async function getSavedHomes(ownerId: string): Promise<SavedHomeView[]> {
  const rows = await getDb().savedHome.findMany({
    where: { ownerId },
    select: { homeId: true, kind: true, district: true, savedAt: true },
    orderBy: { savedAt: "desc" },
  });
  return readLiveSavedHomes(rows);
}

export async function saveHome(
  ownerId: string,
  id: string,
): Promise<SaveHomeResult> {
  const [codes, districts] = await Promise.all([
    resolveWithExisting(ownerId, id),
    listDistricts(),
  ]);
  const resolve =
    codes.status === "read" ? codes.currentId : (value: string) => value;
  const candidate = await readCandidate(
    resolve(id),
    codes.status === "unavailable",
    districts,
  );
  if (candidate.status !== "live") return candidate.status;
  return insertIfAllowed(
    ownerId,
    candidate.targetId,
    candidate.fields,
    resolve,
  );
}

export async function removeHome(
  ownerId: string,
  id: string,
): Promise<RemoveHomeResult> {
  const existing = await listOwnerHomeIds(ownerId);
  const codes = await currentIds([...existing, id]);
  const toDelete =
    codes.status === "read"
      ? existing.filter(
          (homeId) =>
            homeId === id || codes.currentId(homeId) === codes.currentId(id),
        )
      : [id];
  if (toDelete.length > 0) {
    await getDb().savedHome.deleteMany({
      where: { ownerId, homeId: { in: toDelete } },
    });
  }
  return "removed";
}

export async function undoRemoveHome(
  ownerId: string,
  input: UndoRemoveInput,
): Promise<UndoRemoveResult> {
  const [codes, districts] = await Promise.all([
    resolveWithExisting(ownerId, input.id),
    listDistricts(),
  ]);
  const resolve =
    codes.status === "read" ? codes.currentId : (value: string) => value;
  const candidate = await readCandidate(
    resolve(input.id),
    codes.status === "unavailable",
    districts,
  );
  const fields: SavedFields =
    candidate.status === "live"
      ? candidate.fields
      : {
          kind: input.kind,
          district: validSlug(input.district, districts),
          priceAmount: null,
          priceCurrency: null,
        };
  return insertIfAllowed(
    ownerId,
    candidate.targetId,
    fields,
    resolve,
    pastOrNow(input.savedAt),
  );
}
