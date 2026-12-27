import "server-only";
import { getBalance } from "@/modules/credits/data";
import type { Db } from "@/modules/credits/ledger";
import { resultPrice } from "@/modules/credits/schema";
import { listDistricts } from "@/modules/districts/data";
import { latestExchangeRate } from "@/modules/exchange-rate/data";
import { needsSchema, type Needs } from "@/modules/needs/schema";
import { getActiveSharedListings } from "@/modules/shared-listings/data";
import { startOfMonthInLima } from "@/modules/shared-listings/schema";
import { matchesWithPhotos } from "@/modules/shortlist/home-photos";
import {
  assessListings,
  ofAskedKind,
  possibleMatches,
} from "@/modules/shortlist/rank-listings";
import type { SharedHome } from "@/modules/shortlist/schema";
import { isExtractoHome, sharedHome } from "@/modules/shortlist/shared-home";
import { getDb } from "@/server/db";
import {
  alertLimitSchema,
  type AlertLimit,
  type AlertPause,
  type OwnAlerts,
} from "./schema";

export type NewDigest = { id: string; needs: Needs; homeIds: string[] };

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

export async function sentHomeIds(ownerId: string): Promise<Set<string>> {
  const rows = await getDb().alertedHome.findMany({
    where: { ownerId },
    select: { homeId: true },
  });
  return new Set(rows.map(({ homeId }) => homeId));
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
    needs: needsSchema.parse(digest.needs),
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
  const [limit, balance, spent, rows, available, districts, rate] =
    await Promise.all([
      getAlertLimit(ownerId),
      getBalance(ownerId),
      alertCreditsThisMonth(getDb(), ownerId),
      getDb().alertDigest.findMany({
        where: { ownerId },
        orderBy: { createdAt: "desc" },
        include: { homes: true },
      }),
      alertableHomes(),
      listDistricts(),
      latestExchangeRate(),
    ]);
  const digests = rows.map(({ id, createdAt, homes, ...row }) => {
    const needs = needsSchema.parse(row.needs);
    const ids = new Set(homes.map(({ homeId }) => homeId));
    const listings = ofAskedKind(
      needs,
      available.homes.filter((home) => ids.has(home.id)),
    );
    const assessed = assessListings({ needs, listings, districts, rate });
    const matches = possibleMatches(assessed.homes);
    const notLoaded = available.extractoUnavailable
      ? [...ids].filter(isExtractoHome).length
      : 0;
    return {
      id,
      createdAt,
      currency: needs.budget.currency,
      matches,
      hidden: homes.length - matches.length - notLoaded,
      notLoaded,
      rate: assessed.rate,
    };
  });
  const pause = limit && (await pauseOf(ownerId, balance));
  return {
    limit,
    pause,
    balance,
    spent,
    digests: await matchesWithPhotos(digests),
  };
}
