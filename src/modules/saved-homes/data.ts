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
import { groupByCurrentId, readLiveSavedHomes } from "./live-homes";
import {
  kindOfFacts,
  normalizeKind,
  slugForDistrict,
  type MoveHomesResult,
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
  { status: "live"; fields: SavedFields } | { status: "gone" | "not_loaded" };

type NewHome = { homeId: string; fields: SavedFields; savedAt?: Date };

async function listOwnerHomeIds(ownerId: string): Promise<string[]> {
  const rows = await getDb().savedHome.findMany({
    where: { ownerId },
    select: { homeId: true },
  });
  return rows.map(({ homeId }) => homeId);
}

async function resolveWithExisting(ownerId: string, ids: string[]) {
  const existingIds = await listOwnerHomeIds(ownerId);
  const codes = await currentIds([...existingIds, ...ids]);
  return {
    resolve: codes.status === "read" ? codes.currentId : (id: string) => id,
    codesUnavailable: codes.status === "unavailable",
  };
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

async function readCandidates(
  ids: string[],
  codesUnavailable: boolean,
  districts: District[],
): Promise<(id: string) => SaveCandidate> {
  const read = await getSharedHomesByIds({ use: "free", ids });
  const factsById = new Map(
    read.listings.map(({ sourceId, code, facts }) => [
      `${sourceId}/${code}`,
      facts,
    ]),
  );
  const failed = new Set([...read.unavailableIds, ...read.invalidIds]);
  return (id) => {
    const facts = factsById.get(id);
    if (facts) {
      return {
        status: "live",
        fields: {
          kind: kindOfFacts(facts),
          district: slugForDistrict(facts.district, districts),
          priceAmount: facts.rent?.amount ?? null,
          priceCurrency: facts.rent?.currency ?? null,
        },
      };
    }
    const isNotLoaded =
      failed.has(id) || (codesUnavailable && isExtractoId(id));
    return { status: isNotLoaded ? "not_loaded" : "gone" };
  };
}

async function insertAllowed(
  ownerId: string,
  homes: NewHome[],
  resolve: (id: string) => string,
): Promise<Set<string>> {
  return inWriteTransaction(async (db) => {
    if (await isAccountDeleted(db, ownerId)) {
      throw new Error("Account deleted");
    }
    const existing = await db.savedHome.findMany({
      where: { ownerId },
      select: { homeId: true },
    });
    const savedIds = new Set(existing.map(({ homeId }) => resolve(homeId)));
    const added: NewHome[] = [];
    for (const home of homes) {
      const id = resolve(home.homeId);
      if (savedIds.has(id) || savedIds.size >= savedHomesConfig.maxSaved)
        continue;
      savedIds.add(id);
      added.push(home);
    }
    if (added.length > 0) {
      await db.savedHome.createMany({
        data: added.map(({ homeId, fields, savedAt }) => ({
          ownerId,
          homeId,
          ...fields,
          ...(savedAt && { savedAt }),
        })),
      });
    }
    return savedIds;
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
  const [{ resolve, codesUnavailable }, districts] = await Promise.all([
    resolveWithExisting(ownerId, [id]),
    listDistricts(),
  ]);
  const homeId = resolve(id);
  const candidateFor = await readCandidates(
    [homeId],
    codesUnavailable,
    districts,
  );
  const candidate = candidateFor(homeId);
  if (candidate.status !== "live") return candidate.status;
  const savedIds = await insertAllowed(
    ownerId,
    [{ homeId, fields: candidate.fields }],
    resolve,
  );
  return savedIds.has(resolve(homeId)) ? "saved" : "full";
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

export async function moveSavedHomes(
  ownerId: string,
  homes: UndoRemoveInput[],
): Promise<MoveHomesResult> {
  const [{ resolve, codesUnavailable }, districts] = await Promise.all([
    resolveWithExisting(
      ownerId,
      homes.map(({ id }) => id),
    ),
    listDistricts(),
  ]);
  const rows = groupByCurrentId(
    homes.map(({ id, savedAt, ...kept }) => ({
      ...kept,
      homeId: id,
      savedAt: pastOrNow(savedAt),
    })),
    resolve,
  );
  const candidateFor = await readCandidates(
    rows.map(({ id }) => id),
    codesUnavailable,
    districts,
  );
  const savedIds = await insertAllowed(
    ownerId,
    rows.map(({ id, kind, district, savedAt }) => {
      const candidate = candidateFor(id);
      return {
        homeId: id,
        savedAt,
        fields:
          candidate.status === "live"
            ? candidate.fields
            : {
                kind: normalizeKind(kind),
                district: validSlug(district, districts),
                priceAmount: null,
                priceCurrency: null,
              },
      };
    }),
    resolve,
  );
  return {
    handledIds: homes
      .map(({ id }) => id)
      .filter((id) => savedIds.has(resolve(id))),
  };
}

export async function undoRemoveHome(
  ownerId: string,
  input: UndoRemoveInput,
): Promise<UndoRemoveResult> {
  const { handledIds } = await moveSavedHomes(ownerId, [input]);
  return handledIds.length > 0 ? "saved" : "full";
}
