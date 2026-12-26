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

export const notChargedBack = {
  OR: [{ chargeback: null }, { chargeback: { status: "reimbursed" } }],
} satisfies Prisma.PurchaseWhereInput;

async function heldForRefunds(db: Db, ownerId: string): Promise<number> {
  const { _sum } = await db.purchase.aggregate({
    where: {
      ownerId,
      refund: { status: "pending" },
      ...notChargedBack,
    },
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

type PurchasedCredits = { id: string; ownerId: string; credits: number };

async function addEntryOnce(
  db: Db,
  entry: { ownerId: string; key: string; amount: number },
): Promise<void> {
  const { ownerId, key } = entry;
  await db.creditEntry.upsert({
    where: { ownerId_key: { ownerId, key } },
    create: entry,
    update: {},
  });
}

async function removeCredits(
  db: Db,
  { ownerId, credits }: PurchasedCredits,
  key: string,
): Promise<void> {
  const amount = -Math.min(credits, await balanceOf(db, ownerId));
  await addEntryOnce(db, { ownerId, key, amount });
}

export async function removeRefundedCredits(
  db: Db,
  purchase: PurchasedCredits,
): Promise<void> {
  await removeCredits(db, purchase, `refund:${purchase.id}`);
}

const chargebackKey = (id: string) => `refund:${id}:chargeback`;

export async function removeChargedBackCredits(
  db: Db,
  purchase: PurchasedCredits,
): Promise<void> {
  await removeCredits(db, purchase, chargebackKey(purchase.id));
}

export async function returnChargedBackCredits(
  db: Db,
  { id, ownerId }: PurchasedCredits,
): Promise<void> {
  const removed = await db.creditEntry.findUnique({
    where: { ownerId_key: { ownerId, key: chargebackKey(id) } },
  });
  if (!removed) return;
  await addEntryOnce(db, {
    ownerId,
    key: `purchase:${id}:chargeback`,
    amount: -removed.amount,
  });
}
