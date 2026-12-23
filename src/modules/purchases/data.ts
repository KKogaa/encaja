import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import { addPurchasedCredits } from "@/modules/credits/data";
import { getDb } from "@/server/db";
import type { Notice, PaymentProvider } from "@/server/payments/provider";
import type { Pack, Purchase, PurchaseStatus } from "./schema";

const shown = {
  id: true,
  credits: true,
  priceInCentimos: true,
  status: true,
  createdAt: true,
  paidAt: true,
} as const;

const afterNotice: Record<
  PurchaseStatus,
  Record<Notice["status"], PurchaseStatus>
> = {
  pending: { paid: "paid", failed: "failed" },
  failed: { paid: "paid", failed: "failed" },
  paid: { paid: "paid", failed: "paid" },
};

export async function startPurchase(
  ownerId: string,
  pack: Pack,
  provider: PaymentProvider,
  origin: string,
): Promise<string | undefined> {
  const db = getDb();
  const { id } = await db.purchase.create({ data: { ownerId, ...pack } });
  try {
    const { checkoutUrl, providerReference } = await provider.startPurchase({
      purchaseId: id,
      amountInCentimos: pack.priceInCentimos,
      currency: "PEN",
      returnUrl: new URL(`/compras/${id}`, origin).href,
    });
    await db.purchase.update({ where: { id }, data: { providerReference } });
    return checkoutUrl;
  } catch (error) {
    console.error("The payment cannot be started", error);
    await db.purchase.updateMany({
      where: { id, status: "pending" },
      data: { status: "failed" },
    });
    return undefined;
  }
}

async function lockPurchase(db: Prisma.TransactionClient, id: string) {
  await db.$executeRaw`SELECT id FROM purchases WHERE id = ${id} FOR UPDATE`;
  return db.purchase.findUnique({ where: { id } });
}

export async function applyNotice({
  noticeId,
  purchaseId,
  status,
}: Notice): Promise<void> {
  await getDb().$transaction(async (db) => {
    const purchase = await lockPurchase(db, purchaseId);
    if (!purchase) {
      console.warn("A payment notice has no purchase", purchaseId);
      return;
    }
    const { count } = await db.paymentNotice.createMany({
      data: [{ id: noticeId, purchaseId }],
      skipDuplicates: true,
    });
    const next = afterNotice[purchase.status][status];
    if (count === 0 || next === purchase.status) return;
    const paidAt = next === "paid" ? new Date() : null;
    await db.purchase.update({
      where: { id: purchaseId },
      data: { status: next, paidAt },
    });
    if (next === "paid") await addPurchasedCredits(db, purchase);
  });
}

export async function findOwnPurchase(
  ownerId: string,
  id: string,
): Promise<Purchase | null> {
  return getDb().purchase.findFirst({ where: { id, ownerId }, select: shown });
}

export async function listOwnPurchases(ownerId: string): Promise<Purchase[]> {
  return getDb().purchase.findMany({
    where: { ownerId },
    orderBy: { createdAt: "desc" },
    select: shown,
  });
}
