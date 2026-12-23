import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { packOnSale } from "@/modules/purchases/config";
import { hasVerifiedEmail } from "@/server/auth";
import { getDb } from "@/server/db";
import { creditsConfig } from "./config";
import { coverage } from "./coverage";
import {
  resultPrice,
  type Credits,
  type Refusal,
  type ResultKind,
} from "./schema";

type Db = Prisma.TransactionClient;

export type ResultRequest = {
  kind: ResultKind;
  request: string;
  pay: boolean;
};

export type Delivery<Result> =
  | { status: "delivered"; result: Result }
  | { status: "no_match" }
  | { status: Refusal };

type Start = { status: "ready"; reservationId?: string } | { status: Refusal };

const startingKey = "starting";

async function withAccountLock<Result>(
  ownerId: string,
  change: (db: Db) => Promise<Result>,
): Promise<Result> {
  return getDb().$transaction(async (db) => {
    await db.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${ownerId}, 0))`;
    return change(db);
  });
}

async function grantStartingCredits(ownerId: string): Promise<void> {
  const db = getDb();
  const key = startingKey;
  const granted = await db.creditEntry.count({ where: { ownerId, key } });
  if (granted || !(await hasVerifiedEmail(ownerId))) return;
  await db.creditEntry.createMany({
    data: [{ ownerId, key, amount: creditsConfig().starting }],
    skipDuplicates: true,
  });
}

async function balanceOf(db: Db, ownerId: string): Promise<number> {
  const { _sum } = await db.creditEntry.aggregate({
    where: { ownerId },
    _sum: { amount: true },
  });
  return _sum.amount ?? 0;
}

function paidResults(db: Db, ownerId: string, kind: ResultKind) {
  return db.creditResult.findMany({
    where: { ownerId, kind },
    orderBy: { createdAt: "desc" },
    select: { request: true, entryId: true },
  });
}

async function coverageOf(
  db: Db,
  ownerId: string,
  { kind, request }: ResultRequest,
) {
  const paid = await paidResults(db, ownerId, kind);
  return coverage(paid, request, creditsConfig().refinements[kind]);
}

async function refusal(
  db: Db,
  ownerId: string,
  { pay }: ResultRequest,
): Promise<Refusal | undefined> {
  if (!pay) return "needs_credit";
  const balance = await balanceOf(db, ownerId);
  if (balance < resultPrice) return "no_credits";
  const reserved = await db.creditReservation.count({
    where: { ownerId, expiresAt: { gt: new Date() } },
  });
  return balance - reserved * resultPrice < resultPrice ? "busy" : undefined;
}

async function start(ownerId: string, request: ResultRequest): Promise<Start> {
  return withAccountLock(ownerId, async (db) => {
    await db.creditReservation.deleteMany({
      where: { ownerId, expiresAt: { lte: new Date() } },
    });
    const { entryId } = await coverageOf(db, ownerId, request);
    if (entryId) return { status: "ready" };
    const refused = await refusal(db, ownerId, request);
    if (refused) return { status: refused };
    const expiresAt = new Date(Date.now() + creditsConfig().reservationMs);
    const { id } = await db.creditReservation.create({
      data: { ownerId, expiresAt },
    });
    return { status: "ready", reservationId: id };
  });
}

async function release(ownerId: string, id: string | undefined) {
  if (id)
    await getDb().creditReservation.deleteMany({ where: { id, ownerId } });
}

async function settle(
  ownerId: string,
  request: ResultRequest,
  reservationId: string | undefined,
): Promise<Refusal | undefined> {
  const { kind, request: text } = request;
  return withAccountLock(ownerId, async (db) => {
    if (reservationId)
      await db.creditReservation.deleteMany({
        where: { id: reservationId, ownerId },
      });
    const { entryId } = await coverageOf(db, ownerId, request);
    if (entryId) {
      await db.creditResult.createMany({
        data: [{ ownerId, kind, request: text, entryId }],
        skipDuplicates: true,
      });
      return undefined;
    }
    const refused = await refusal(db, ownerId, request);
    if (refused) return refused;
    await db.creditEntry.create({
      data: {
        ownerId,
        key: `${kind}:${text}`,
        amount: -resultPrice,
        results: { create: { ownerId, kind, request: text } },
      },
    });
    return undefined;
  });
}

export async function getBalance(ownerId: string): Promise<number> {
  await grantStartingCredits(ownerId);
  return balanceOf(getDb(), ownerId);
}

export async function getCredits(
  ownerId: string,
  kind: ResultKind,
): Promise<Credits> {
  await grantStartingCredits(ownerId);
  const db = getDb();
  const [balance, paid] = await Promise.all([
    balanceOf(db, ownerId),
    paidResults(db, ownerId, kind),
  ]);
  const refinementsPerCredit = creditsConfig().refinements[kind];
  const { freeRefinements } = coverage(paid, undefined, refinementsPerCredit);
  return {
    balance,
    onSale: packOnSale() !== undefined,
    freeRefinements,
    refinementsPerCredit,
    paid: paid.map(({ request }) => request),
  };
}

export async function addPurchasedCredits(
  db: Db,
  purchase: { id: string; ownerId: string; credits: number },
): Promise<void> {
  const { id, ownerId, credits } = purchase;
  await db.creditEntry.createMany({
    data: [{ ownerId, key: `purchase:${id}`, amount: credits }],
    skipDuplicates: true,
  });
}

export async function deliverResult<Result>(
  ownerId: string,
  request: ResultRequest,
  produce: () => Promise<Result | null>,
): Promise<Delivery<Result>> {
  await grantStartingCredits(ownerId);
  const started = await start(ownerId, request);
  if (started.status !== "ready") return started;
  const { reservationId } = started;
  try {
    const result = await produce();
    if (result === null) {
      await release(ownerId, reservationId);
      return { status: "no_match" };
    }
    const refused = await settle(ownerId, request, reservationId);
    return refused ? { status: refused } : { status: "delivered", result };
  } catch (error) {
    await release(ownerId, reservationId);
    throw error;
  }
}
