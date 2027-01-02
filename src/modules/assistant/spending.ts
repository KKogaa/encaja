import "server-only";
import { z } from "zod";
import type { Db } from "@/modules/credits/ledger";
import { getActiveExtractoSales } from "@/modules/extracto-homes/sales";
import { getOwnSaleListings } from "@/modules/listings/data";
import {
  currentIds,
  isExtractoId,
} from "@/modules/shared-listings/current-ids";
import { isSaleHomeId, saleHomeId } from "@/modules/shortlist/own-sales";
import { homesFor } from "@/modules/shortlist/own-shortlist";
import { isExtractoHome } from "@/modules/shortlist/shared-home";
import { getDb } from "@/server/db";
import { assistantConfig } from "./config";
import { dailyLimitSchema, type DailyLimit } from "./schema";

const homeIdsSchema = z.array(z.string());

export type Operation = {
  ownerId: string;
  operationId: string | undefined;
  request: string | undefined;
};

export type SavedResult = {
  answer: string;
  homeIds: string[];
  createdAt: Date;
};

export async function getDailyLimit(
  ownerId: string,
  db: Db = getDb(),
): Promise<DailyLimit> {
  const row = await db.assistantLimit.findUnique({ where: { ownerId } });
  return row
    ? dailyLimitSchema.parse(row.dailyCredits)
    : assistantConfig().initialDailyLimit;
}

export async function setDailyLimit(
  ownerId: string,
  dailyCredits: DailyLimit,
): Promise<void> {
  await getDb().assistantLimit.upsert({
    where: { ownerId },
    create: { ownerId, dailyCredits },
    update: { dailyCredits },
  });
}

function minutesAgo(minutes: number): Date {
  return new Date(Date.now() - minutes * 60_000);
}

function savedSince(): Date {
  return minutesAgo(assistantConfig().savedHours * 60);
}

function sameOperation({ operationId, request }: Operation) {
  if (operationId) return { operationId, createdAt: { gt: savedSince() } };
  const since = minutesAgo(assistantConfig().repeatMinutes);
  return request ? { request, createdAt: { gt: since } } : undefined;
}

export async function findSavedResult(
  db: Db,
  operation: Operation,
): Promise<SavedResult | undefined> {
  const same = sameOperation(operation);
  if (!same) return undefined;
  const row = await db.assistantResult.findFirst({
    where: { ownerId: operation.ownerId, ...same },
    orderBy: { createdAt: "desc" },
  });
  return row
    ? { ...row, homeIds: homeIdsSchema.parse(row.homeIds) }
    : undefined;
}

export async function saveResult(
  db: Db,
  { ownerId, operationId, request }: Operation & { request: string },
  { answer, homeIds, createdAt }: SavedResult,
): Promise<void> {
  await db.assistantResult.deleteMany({
    where: { ownerId, createdAt: { lte: savedSince() } },
  });
  await db.assistantResult.create({
    data: { ownerId, operationId, request, answer, homeIds, createdAt },
  });
}

async function missingHomes(
  ownerId: string,
  homeIds: string[],
  rooms: boolean,
) {
  const { homes, extractoUnavailable } = await homesFor(
    ownerId,
    "assistant",
    rooms,
  );
  const ids = new Set(homes.map(({ id }) => id));
  const missing = homeIds.filter((id) => !ids.has(id));
  return { ids, missing, extractoUnavailable };
}

type SavedStatus = "available" | "gone" | "not_loaded";

async function movedStatus(
  missing: string[],
  ids: Set<string | undefined>,
): Promise<SavedStatus> {
  if (!missing.every(isExtractoId)) return "gone";
  const codes = await currentIds(missing);
  if (codes.status === "unavailable") return "not_loaded";
  return missing.every((id) => ids.has(codes.currentId(id)))
    ? "available"
    : "gone";
}

async function savedSalesStatus(homeIds: string[]): Promise<SavedStatus> {
  const { homes, salesUnavailable } = await getActiveExtractoSales({
    use: "assistant",
  });
  const ids = new Set(homes.map(({ code }) => saleHomeId(code)));
  const missing = homeIds.filter((id) => !ids.has(id));
  if (missing.length === 0) return "available";
  return salesUnavailable ? "not_loaded" : movedStatus(missing, ids);
}

export async function savedResultStatus(
  ownerId: string,
  { homeIds }: SavedResult,
): Promise<SavedStatus> {
  const sales = await getOwnSaleListings(ownerId);
  const own = new Set(sales.map(({ id }) => id));
  if (homeIds.some((id) => isSaleHomeId(id) || own.has(id)))
    return savedSalesStatus(homeIds.filter((id) => !own.has(id)));
  const wholeHomes = await missingHomes(ownerId, homeIds, false);
  const { ids, missing, extractoUnavailable } =
    !wholeHomes.extractoUnavailable && wholeHomes.missing.some(isExtractoHome)
      ? await missingHomes(ownerId, homeIds, true)
      : wholeHomes;
  if (missing.length === 0) return "available";
  if (extractoUnavailable && missing.every(isExtractoHome)) return "not_loaded";
  return movedStatus(missing, ids);
}
