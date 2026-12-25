import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { startOfTodayInLima } from "@/modules/shared-listings/schema";
import { resultPrice } from "./schema";

export type Db = Prisma.TransactionClient;

async function ledgerTotal(db: Db, ownerId: string): Promise<number> {
  const { _sum } = await db.creditEntry.aggregate({
    where: { ownerId },
    _sum: { amount: true },
  });
  return _sum.amount ?? 0;
}

async function heldForRefunds(db: Db, ownerId: string): Promise<number> {
  const { _sum } = await db.purchase.aggregate({
    where: { ownerId, refund: { status: "pending" } },
    _sum: { credits: true },
  });
  return _sum.credits ?? 0;
}

export async function balanceOf(db: Db, ownerId: string): Promise<number> {
  const total = await ledgerTotal(db, ownerId);
  return total - (await heldForRefunds(db, ownerId));
}

export async function reservedCredits(
  db: Db,
  ownerId: string,
  byAssistant?: true,
): Promise<number> {
  const reservations = await db.creditReservation.count({
    where: { ownerId, byAssistant, expiresAt: { gt: new Date() } },
  });
  return reservations * resultPrice;
}

export async function spentByAssistantToday(
  db: Db,
  ownerId: string,
): Promise<number> {
  const { _sum } = await db.creditEntry.aggregate({
    where: {
      ownerId,
      byAssistant: true,
      createdAt: { gte: startOfTodayInLima() },
    },
    _sum: { amount: true },
  });
  return -(_sum.amount ?? 0);
}

export async function hasUnspentCredits(
  db: Db,
  { ownerId, credits }: { ownerId: string; credits: number },
): Promise<boolean> {
  const balance = await balanceOf(db, ownerId);
  return balance - (await reservedCredits(db, ownerId)) >= credits;
}

export async function removeRefundedCredits(
  db: Db,
  purchase: { id: string; ownerId: string; credits: number },
): Promise<void> {
  const { id, ownerId, credits } = purchase;
  const key = `refund:${id}`;
  const amount = -Math.min(credits, await balanceOf(db, ownerId));
  await db.creditEntry.upsert({
    where: { ownerId_key: { ownerId, key } },
    create: { ownerId, key, amount },
    update: {},
  });
}
