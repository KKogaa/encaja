import "server-only";
import { getBalance } from "@/modules/credits/data";
import type { Db } from "@/modules/credits/ledger";
import { resultPrice } from "@/modules/credits/schema";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { getOwnNeeds } from "@/modules/needs/data";
import {
  isPurchase,
  searchNeedsSchema,
  type SearchNeeds,
} from "@/modules/needs/schema";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { startOfMonthInLima } from "@/modules/shared-listings/schema";
import { matchesWithAdverts } from "@/modules/shortlist/home-adverts";
import { withDistances } from "@/modules/shortlist/home-distances";
import { matchesWithExtras } from "@/modules/shortlist/home-photos";
import { activeSaleHomes } from "@/modules/shortlist/own-sales";
import {
  assessListings,
  ofAskedKind,
  possibleMatches,
} from "@/modules/shortlist/rank-listings";
import type { SharedHome } from "@/modules/shortlist/schema";
import { sharedHome } from "@/modules/shortlist/shared-home";
import { getDb } from "@/server/db";
import { saleMatches } from "./sale-matches";
import {
  alertLimitSchema,
  type AlertLimit,
  type AlertPause,
  type Digest,
  type OwnAlerts,
  type RentDigest,
} from "./schema";

export type NewDigest = {
  id: string;
  needs: SearchNeeds;
  homeIds: string[];
};

export type LatestDigest = { createdAt: Date; homes: number };

export async function getAlertLimit(
  ownerId: string,
  db: Db = getDb(),
): Promise<AlertLimit | undefined> {
  const row = await db.alertSetting.findUnique({ where: { ownerId } });
  return row ? alertLimitSchema.parse(row.monthlyCredits) : undefined;
}

export async function setAlertLimit(
  ownerId: string,
  monthlyCredits: AlertLimit,
): Promise<void> {
  await getDb().alertSetting.upsert({
    where: { ownerId },
    create: { ownerId, monthlyCredits },
    update: { monthlyCredits },
  });
}

export async function turnOffAlerts(ownerId: string): Promise<void> {
  await getDb().alertSetting.deleteMany({ where: { ownerId } });
}

export async function listAlertOwners(): Promise<string[]> {
  const rows = await getDb().alertSetting.findMany({
    select: { ownerId: true },
    orderBy: { ownerId: "asc" },
  });
  return rows.map(({ ownerId }) => ownerId);
}

export async function alertCreditsThisMonth(
  db: Db,
  ownerId: string,
): Promise<number> {
  const sent = await db.alertDigest.count({
    where: { ownerId, createdAt: { gte: startOfMonthInLima() } },
  });
  return sent * resultPrice;
}

export async function alertRefusal(
  db: Db,
  ownerId: string,
): Promise<"alert_limit" | undefined> {
  const limit = (await getAlertLimit(ownerId, db)) ?? 0;
  const spent = await alertCreditsThisMonth(db, ownerId);
  return limit - spent < resultPrice ? "alert_limit" : undefined;
}

export async function alertableHomes(): Promise<{
  homes: SharedHome[];
  extractoUnavailable: boolean;
}> {
  const { listings, extractoUnavailable } = await getActiveSharedListings({
    use: "paid",
    rooms: true,
  });
  return { homes: listings.map(sharedHome), extractoUnavailable };
}

export async function sentToAnyone(): Promise<string[]> {
  const rows = await getDb().alertedHome.findMany({
    distinct: ["homeId"],
    select: { homeId: true },
  });
  return rows.map(({ homeId }) => homeId);
}

export async function sentHomeIds(ownerId: string): Promise<string[]> {
  const rows = await getDb().alertedHome.findMany({
    where: { ownerId },
    select: { homeId: true },
  });
  return rows.map(({ homeId }) => homeId);
}

export async function findDigestWithAny(
  db: Db,
  ownerId: string,
  homeIds: string[],
): Promise<NewDigest | undefined> {
  const digest = await db.alertDigest.findFirst({
    where: { ownerId, homes: { some: { homeId: { in: homeIds } } } },
    include: { homes: true },
  });
  if (!digest) return undefined;
  return {
    id: digest.id,
    needs: searchNeedsSchema.parse(digest.needs),
    homeIds: digest.homes.map(({ homeId }) => homeId),
  };
}

export async function saveDigest(
  db: Db,
  ownerId: string,
  { id, needs, homeIds }: NewDigest,
): Promise<void> {
  await db.alertDigest.create({
    data: {
      id,
      ownerId,
      needs,
      homes: { create: homeIds.map((homeId) => ({ ownerId, homeId })) },
    },
  });
}

export async function getLatestDigest(
  ownerId: string,
): Promise<LatestDigest | undefined> {
  const row = await getDb().alertDigest.findFirst({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { homes: true } } },
  });
  return row
    ? { createdAt: row.createdAt, homes: row._count.homes }
    : undefined;
}

async function pauseOf(
  ownerId: string,
  balance: number,
): Promise<AlertPause | undefined> {
  const limited = await alertRefusal(getDb(), ownerId);
  if (limited) return limited;
  return balance < resultPrice ? "no_credits" : undefined;
}

export async function getOwnAlerts(ownerId: string): Promise<OwnAlerts> {
  const [limit, balance, spent, stored, saved, available, districts, rate] =
    await Promise.all([
      getAlertLimit(ownerId),
      getBalance(ownerId),
      alertCreditsThisMonth(getDb(), ownerId),
      getOwnNeeds(ownerId),
      getDb().alertDigest.findMany({
        where: { ownerId },
        orderBy: { createdAt: "desc" },
        include: { homes: true },
      }),
      alertableHomes(),
      listDistricts(),
      latestExchangeRate(),
    ]);
  const rows = saved.map((row) => ({
    ...row,
    needs: searchNeedsSchema.parse(row.needs),
  }));
  const buys = stored.status === "saved" && isPurchase(stored.needs);
  const sales =
    buys || rows.some(({ needs }) => isPurchase(needs))
      ? await activeSaleHomes("paid")
      : { homes: [], salesUnavailable: false };
  const codes = await currentIds(
    saved.flatMap(({ homes }) => homes.map(({ homeId }) => homeId)),
  );
  const digestOf = async ({
    id,
    createdAt,
    homes,
    needs,
  }: (typeof rows)[number]): Promise<Digest> => {
    const ids = new Set(
      homes.map(({ homeId }) =>
        codes.status === "read" ? codes.currentId(homeId) : homeId,
      ),
    );
    const listed = (home: { id?: string }) => ids.has(home.id ?? "");
    const unread = (unavailable: boolean, listings: { id?: string }[]) => {
      if (!unavailable && codes.status === "read") return 0;
      const loaded = new Set(listings.map((home) => home.id));
      return [...ids].filter((id) => isExtractoId(id) && !loaded.has(id))
        .length;
    };
    if (isPurchase(needs)) {
      const listings = sales.homes.filter(listed);
      const found = saleMatches({ needs, listings, districts, rate });
      const notLoaded = unread(sales.salesUnavailable, listings);
      return {
        operation: "buy",
        id,
        createdAt,
        ...found,
        hidden: ids.size - found.matches.length - notLoaded,
        notLoaded,
      };
    }
    const listings = ofAskedKind(needs, available.homes.filter(listed));
    const assessed = assessListings(
      await withDistances({ needs, listings, districts, rate }),
    );
    const matches = possibleMatches(assessed.homes);
    const notLoaded = unread(available.extractoUnavailable, listings);
    return {
      operation: "rent",
      id,
      createdAt,
      currency: needs.budget.currency,
      matches,
      hidden: ids.size - matches.length - notLoaded,
      notLoaded,
      rate: assessed.rate,
    };
  };
  const digests = await Promise.all(rows.map(digestOf));
  const [rentals, purchases] = await Promise.all([
    matchesWithExtras(
      digests.filter(
        (digest): digest is RentDigest => digest.operation === "rent",
      ),
    ),
    matchesWithAdverts(digests.filter((digest) => digest.operation === "buy")),
  ]);
  const filled = new Map<string, Digest>(
    [...rentals, ...purchases].map((digest) => [digest.id, digest]),
  );
  return {
    limit,
    pause: limit && (await pauseOf(ownerId, balance)),
    balance,
    spent,
    salesUnavailable:
      sales.salesUnavailable ||
      digests.some(
        (digest) => digest.operation === "buy" && digest.notLoaded > 0,
      ),
    digests: digests.map((digest) => filled.get(digest.id) ?? digest),
  };
}
